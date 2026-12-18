"""Read OWNER/REPO NUMBER via gh. Print one complete review or rerun snapshot.
On inconsistent pages or a failed read, exit nonzero with a diagnostic and no JSON.
"""

import argparse
import json
import re
import subprocess
import sys


BOTS = {
    "chatgpt-codex-connector": "Codex",
    "claude": "Claude",
    "cubic-dev-ai": "Cubic",
    "cursor": "Cursor",
}
PAGE = "totalCount pageInfo { hasNextPage endCursor }"
SOURCE = "id url body createdAt author { login __typename } authorAssociation"
INLINE = SOURCE + " databaseId: fullDatabaseId path line originalLine pullRequestReview { id state }"
THREAD = """
  id isResolved isOutdated
  comments(first:20) { %s nodes { %s } }
""" % (PAGE, INLINE)
REVIEW = SOURCE + " state submittedAt commit { oid }"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def route(author, bots):
    if author and author.get("__typename") == "User":
        return "human"
    if author and author.get("__typename") in ("Bot", "App"):
        login = (author.get("login") or "").lower().removesuffix("[bot]")
        if login in bots:
            return bots[login]
    return "unknown"


def graphql(query, **variables):
    data = json.dumps({"query": query, "variables": variables}).encode()
    result = json.loads(subprocess.check_output(["gh", "api", "graphql", "--input", "-"], input=data))
    require(not result.get("errors"), "GraphQL returned errors")
    return result["data"]


def pages(fetch):
    seen, cursors = set(), set()
    cursor = total = None
    while True:
        page = fetch(cursor)
        if total is None:
            total = page["totalCount"]
        require(type(total) is int and page["totalCount"] == total, "connection size changed")
        require(isinstance(page["nodes"], list), "missing nodes")
        for node in page["nodes"]:
            require(node["id"] and node["id"] not in seen, "invalid or duplicate node")
            seen.add(node["id"])
            yield node
        info = page["pageInfo"]
        if info["hasNextPage"] is False:
            require(len(seen) == total, "incomplete connection")
            return
        cursor = info["endCursor"]
        require(info["hasNextPage"] is True and cursor and cursor not in cursors, "invalid cursor")
        cursors.add(cursor)


def pull(repo, number, selection, **variables):
    owner, name = repo.split("/")
    extra = ", $after:String" if variables else ""
    query = """
      query($owner:String!, $name:String!, $number:Int!%s) {
        repository(owner:$owner, name:$name) {
          pullRequest(number:$number) { headRefOid %s }
        }
      }""" % (extra, selection)
    return graphql(query, owner=owner, name=name, number=number, **variables)["repository"]["pullRequest"]


def inline_comments(thread):
    def fetch(cursor):
        if cursor is None:
            return thread["comments"]
        query = """
          query($id:ID!, $after:String!) {
            node(id:$id) { ... on PullRequestReviewThread {
              comments(first:100, after:$after) { %s nodes { %s } }
            } }
          }""" % (PAGE, INLINE)
        return graphql(query, id=thread["id"], after=cursor)["node"]["comments"]

    for comment in pages(fetch):
        review = comment["pullRequestReview"]
        require(review and review["id"] and review["state"], "missing inline review")
        if review["state"] != "PENDING":
            reply_id = str(comment["databaseId"])
            require(re.fullmatch(r"[0-9]+", reply_id), "missing inline comment ID")
            comment["databaseId"] = int(reply_id)
            yield comment


def snapshot(repo, number, bots):
    head = pull(repo, number, "")["headRefOid"]
    require(head, "missing PR head")

    def read(field, fields):
        selection = "%s(first:100, after:$after) { %s nodes { %s } }" % (field, PAGE, fields)

        def fetch(cursor):
            pr = pull(repo, number, selection, after=cursor)
            require(pr["headRefOid"] == head, "PR head changed")
            return pr[field]

        return pages(fetch)

    def source(item):
        require(item["url"] and isinstance(item["body"], str) and item["authorAssociation"],
                "missing source")
        item["route"] = route(item["author"], bots)
        return item

    reviews = []
    for review in read("reviews", REVIEW):
        require(review["state"], "missing review state")
        if review["state"] != "PENDING":
            reviews.append(source(review))
    comments = [source(c) for c in read("comments", SOURCE)]
    threads, unresolved, active = [], [], []
    for thread in read("reviewThreads", THREAD):
        require(type(thread["isResolved"]) is bool and type(thread["isOutdated"]) is bool,
                "missing thread status")
        require(thread["comments"]["totalCount"], "thread without comments")
        thread["comments"] = [source(c) for c in inline_comments(thread)]
        if not thread["comments"]:
            continue
        threads.append(thread)
        if not thread["isResolved"]:
            unresolved.append(thread["id"])
            if not thread["isOutdated"]:
                active.append(thread["id"])
    require(pull(repo, number, "")["headRefOid"] == head, "PR head changed")
    return dict(head=head, threads=threads, unresolved=unresolved, active=active,
                reviews=reviews, comments=comments)


def reruns(repo, head):
    url = f"repos/{repo}/actions/runs?head_sha={head}&per_page=100"
    result = json.loads(subprocess.check_output(["gh", "api", url, "--paginate", "--slurp"]))
    require(isinstance(result, list) and result, "missing Actions pages")
    count = result[0]["total_count"]
    attempts = {}
    for page in result:
        require(page["total_count"] == count, "Actions run count changed")
        for run in page["workflow_runs"]:
            attempt = run["run_attempt"]
            require(run["head_sha"] == head and run["id"] not in attempts, "unexpected run")
            require(type(attempt) is int and attempt >= 1, "missing run attempt")
            attempts[run["id"]] = attempt
    require(len(attempts) == count, "incomplete Actions history")
    used = sum(attempt - 1 for attempt in attempts.values())
    return dict(head=head, attempts=attempts, used=used, remaining=max(0, 3 - used))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo")
    parser.add_argument("number", type=int)
    parser.add_argument("--alias", action="append", default=[], metavar="LOGIN=BOT")
    parser.add_argument("--reruns", action="store_true")
    args = parser.parse_args(argv)
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", args.repo) or args.number <= 0:
        parser.error("expected OWNER/REPO and a positive PR number")
    bots = BOTS.copy()
    for alias in args.alias:
        login, _, bot = alias.partition("=")
        if not login or login.lower() in bots or bot not in BOTS.values():
            parser.error("use a new alias and a recognized bot name")
        bots[login.lower()] = bot
    try:
        if args.reruns:
            head = pull(args.repo, args.number, "")["headRefOid"]
            require(head, "missing PR head")
            result = reruns(args.repo, head)
            require(pull(args.repo, args.number, "")["headRefOid"] == head, "PR head changed")
        else:
            result = snapshot(args.repo, args.number, bots)
    except (OSError, subprocess.CalledProcessError, KeyError, TypeError, ValueError, AttributeError) as exc:
        print(f"Incomplete read: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
