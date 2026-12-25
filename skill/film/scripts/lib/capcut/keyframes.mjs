import { id } from "./templates.mjs";

export function number(n, label, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(n) || n < min || n > max) throw new Error("Invalid " + label + ": " + n);
  return n;
}

export function zoom(s, values) {
  const pair = Array.isArray(values) ? values : [values, values];
  if (pair.length !== 2 || !s.clip || !s.uniform_scale?.on) throw new Error("Expected uniform scale or [start,end]");
  const [a, b] = pair.map(v => number(v, "scale", 0.01, 10));
  s.clip.scale = { x: a, y: a };
  s.uniform_scale.value = a;
  s.common_keyframes = (s.common_keyframes ?? []).filter(
    k => !["KFTypeScaleX", "KFTypeScaleY"].includes(k.property_type),
  );
  if (a === b) return;
  s.common_keyframes.push({
    id: id(),
    material_id: "",
    property_type: "KFTypeScaleX",
    keyframe_list: [a, b].map((value, i) => ({
      id: id(),
      curveType: "Line",
      time_offset: i * s.target_timerange.duration,
      left_control: { x: 0, y: 0 },
      right_control: { x: 0, y: 0 },
      values: [value],
      string_value: "",
      graphID: "",
    })),
  });
}

export function caption(m, text) {
  const body = JSON.parse(m.content);
  if (!text?.trim() || body.styles.length !== 1 || m.base_content) throw new Error("Use nonempty single-style text");
  body.text = text;
  body.styles[0].range = [0, text.length];
  m.content = JSON.stringify(body);
}

export function grade(d, s, settings) {
  if (!settings || !Object.keys(settings).length) throw new Error("Specify an adjustment");
  for (const [key, value] of Object.entries(settings)) {
    const matches = d.materials.effects.filter(e => s.extra_material_refs.includes(e.id) && e.type === key);
    if (matches.length !== 1)
      throw new Error("Missing or ambiguous adjustment " + key + ". Set it once in the calibration project.");
    matches[0].value = number(value, key, -1, 1);
  }
}
