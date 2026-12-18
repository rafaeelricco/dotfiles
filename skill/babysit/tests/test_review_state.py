import io
import json
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import review_state as rs


def page(nodes, cursor=None, total=None):
    return dict(nodes=nodes, totalCount=len(nodes) if total is None else total,
                pageInfo=dict(hasNextPage=bool(cursor), endCursor=cursor))


def source(i, kind="User", **fields):
    return dict(id=str(i), url=f"https://example.com/{i}", body="text", authorAssociation="MEMBER",
                author={"login": "cursor", "__typename": kind}, **fields)


def inline(n, state="COMMENTED"):
    return source(n, databaseId=n, pullRequestReview=dict(id="r" + str(n), state=state))


def thread(n, resolved=False, outdated=False):
    return dict(id=f"t{n}", isResolved=resolved, isOutdated=outdated, comments=page([inline(n)]))


def pr(**fields):
    return {"data": {"repository": {"pullRequest": {"headRefOid": "abc", **fields}}}}


class ReviewState(unittest.TestCase):
    def cli(self, responses, *args, failed=False):
        queries = []
        responses = iter(responses)

        def read(cmd, input=None):
            self.assertEqual(cmd[:2], ["gh", "api"])
            if input:
                self.assertEqual(cmd[2:], ["graphql", "--input", "-"])
                queries.append(json.loads(input))
                self.assertTrue(queries[-1]["query"].strip().startswith("query("))
            else:
                self.assertEqual(cmd[2:], ["repos/foo/bar/actions/runs?head_sha=abc&per_page=100",
                                          "--paginate", "--slurp"])
            value = next(responses)
            if isinstance(value, Exception):
                raise value
            return json.dumps(value).encode()

        out, err = io.StringIO(), io.StringIO()
        with patch.object(subprocess, "check_output", side_effect=read), redirect_stdout(out), redirect_stderr(err):
            code = rs.main(["foo/bar", "12", *args])
        self.assertEqual(code, int(failed), err.getvalue())
        if failed:
            self.assertEqual(out.getvalue(), "")
            self.assertIn("Incomplete read", err.getvalue())
            return
        return json.loads(out.getvalue()), queries

    def test_author_type_before_name(self):
        for kind, login, expected in [
            ("User", "cursor", "human"), ("User", "claude[bot]", "human"),
            ("Bot", "cursor[bot]", "Cursor"), ("App", "CLAUDE", "Claude"),
            ("Bot", "other", "unknown"), (None, "cursor", "unknown"),
        ]:
            self.assertEqual(rs.route({"login": login, "__typename": kind}, rs.BOTS), expected)
        self.assertEqual(rs.route(None, rs.BOTS), "unknown")

    def test_documented_alias_applies_to_bots_only(self):
        bot = source(1, "Bot")
        bot["author"]["login"] = "alias[bot]"
        human = source(2, "User")
        human["author"]["login"] = "alias"
        result, _ = self.cli([
            pr(), pr(reviews=page([])), pr(comments=page([bot, human])),
            pr(reviewThreads=page([])), pr(),
        ], "--alias", "alias=Codex")
        self.assertEqual([c["route"] for c in result["comments"]], ["Codex", "human"])
        self.assertEqual(result["unresolved"], [])

    def test_all_pages_and_published_threads_only(self):
        active = thread(101)
        active["comments"] = page([inline(i) for i in range(20)], "next-comment", 22)
        pending = thread(103)
        pending["comments"] = page([inline(103, "PENDING")])
        result, queries = self.cli([
            pr(),
            pr(reviews=page([source("draft", state="PENDING")], "review", 2)),
            pr(reviews=page([source("r1", state="COMMENTED")], total=2)),
            pr(comments=page([source("issue", "Bot")])),
            pr(reviewThreads=page([thread(n, True) for n in range(100)], "next-thread", 103)),
            pr(reviewThreads=page([active, thread(102, outdated=True), pending], total=103)),
            {"data": {"node": {"comments": page([inline(20, "PENDING"), inline(21)], total=22)}}},
            pr(),
        ])
        self.assertEqual(result["head"], "abc")
        self.assertEqual(result["active"], ["t101"])
        self.assertEqual(result["unresolved"], ["t101", "t102"])
        self.assertEqual(len(result["threads"]), 102)
        comments = result["threads"][100]["comments"]
        self.assertEqual([c["databaseId"] for c in comments], [*range(20), 21])
        self.assertEqual(comments[-1]["pullRequestReview"]["id"], "r21")
        self.assertEqual([r["id"] for r in result["reviews"]], ["r1"])
        self.assertEqual(result["reviews"][0]["route"], "human")
        self.assertEqual(result["comments"][0]["route"], "Cursor")
        self.assertEqual(result["comments"][0]["url"], "https://example.com/issue")
        self.assertEqual(queries[5]["variables"]["after"], "next-thread")
        self.assertEqual(queries[6]["variables"], {"id": "t101", "after": "next-comment"})

    def test_reply_target_uses_full_id_and_rejects_missing_ids(self):
        item = thread(1)
        root = item["comments"]["nodes"][0]
        responses = [pr(), pr(reviews=page([])), pr(comments=page([])),
                     pr(reviewThreads=page([item])), pr()]
        root["databaseId"] = None
        self.cli(responses, failed=True)
        root["databaseId"] = "4294967297"
        result, queries = self.cli(responses)
        self.assertIn("fullDatabaseId", queries[3]["query"])
        self.assertEqual(result["threads"][0]["comments"][0]["databaseId"], 4294967297)

    def test_partial_or_stale_read_never_emits_a_snapshot(self):
        empty = [pr(), pr(reviews=page([])), pr(comments=page([]))]
        for tail in [
            [dict(pr(), errors=[{"message": "partial"}])],
            [pr(reviewThreads=page([], total=1))],
            [pr(reviewThreads=page([dict(thread(1), comments=page([source(0)]))]))],
            [pr(reviewThreads=page([thread(0)], "a", 3)), pr(reviewThreads=page([thread(1)], "a", 3))],
            [pr(reviewThreads=page([thread(0), thread(0)]))],
            [pr(reviewThreads=page([dict(thread(0), comments=page([], total=1))]))],
            [pr(reviewThreads=page([])), pr(headRefOid="changed")],
            [subprocess.CalledProcessError(1, "gh")],
        ]:
            with self.subTest(tail=tail):
                self.cli(empty + tail, failed=True)

    def test_rerun_budget_spans_runs_and_pages_on_one_head(self):
        def runs(run_id, attempt):
            return dict(total_count=2, workflow_runs=[dict(id=run_id, run_attempt=attempt, head_sha="abc")])

        for attempts, expected in [((3, 2), 0), ((1, 1), 3), ((5, 2), 0), ((1, 2), 2)]:
            result, _ = self.cli([pr(), [runs(1, attempts[0]), runs(2, attempts[1])], pr()], "--reruns")
            self.assertEqual(result["remaining"], expected)
        wrong = runs(2, 1)
        wrong["workflow_runs"][0]["head_sha"] = "other"
        for pages in [[runs(1, 1)], [runs(1, 2), runs(1, 2)], [runs(1, 1), wrong]]:
            self.cli([pr(), pages], "--reruns", failed=True)
