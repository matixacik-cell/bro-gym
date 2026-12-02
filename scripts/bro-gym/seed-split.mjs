#!/usr/bin/env node
// bro-gym fork: load the 4-day Upper/Lower split into one account, through
// the app's own API (workout presets + a sequential workout plan), and
// optionally give a training partner "View Reports" family access.
//
// Safe to run again: exercises, presets and the plan are matched by name and
// reused, never duplicated. Works against any SparkyFitness URL (local Docker
// or a server), because it only uses the public HTTP API.
//
//   node scripts/bro-gym/seed-split.mjs \
//     --url http://localhost:3484 --email you@example.com \
//     [--partner-email friend@example.com] [--signup --name "Your Name"]
//
// The password is read from the BRO_GYM_PASSWORD environment variable so it
// never lands in shell history or the repo.

import { parseArgs } from "node:util";

const SPLIT = [
  {
    name: "Upper A",
    exercises: [
      ["Incline Dumbbell Press", 3, 6, 10],
      ["Machine Row", 3, 8, 12],
      ["Lat Pulldown", 3, 8, 12],
      ["Lateral Raise", 3, 12, 20],
      ["Bicep Curl", 2, 8, 12],
      ["Tricep Pushdown", 2, 10, 15],
    ],
  },
  {
    name: "Lower A",
    exercises: [
      ["Hack Squat", 3, 6, 10],
      ["Romanian Deadlift", 3, 6, 10],
      ["Leg Extension", 2, 10, 15],
      ["Seated Leg Curl", 2, 10, 15],
      ["Calf Raise", 3, 10, 15],
    ],
  },
  {
    name: "Upper B",
    exercises: [
      ["Machine Chest Press", 3, 6, 10],
      ["Machine Row", 3, 8, 12],
      ["Assisted Pull-Up", 3, 6, 10],
      ["Lateral Raise", 3, 12, 20],
      ["Hammer Curl", 2, 8, 12],
      ["Overhead Tricep Extension", 2, 10, 15],
    ],
  },
  {
    name: "Lower B",
    exercises: [
      ["Leg Press", 3, 8, 12],
      ["Romanian Deadlift", 3, 6, 10],
      ["Leg Extension", 2, 10, 15],
      ["Seated Leg Curl", 2, 10, 15],
      ["Calf Raise", 3, 10, 15],
    ],
  },
];

// Library details for each exercise the split uses.
const EXERCISES = {
  "Incline Dumbbell Press": [
    ["dumbbell", "bench"],
    ["chest"],
    ["shoulders", "triceps"],
  ],
  "Machine Chest Press": [["machine"], ["chest"], ["shoulders", "triceps"]],
  "Machine Row": [["machine"], ["middle back", "lats"], ["biceps"]],
  "Lat Pulldown": [["cable"], ["lats"], ["biceps", "middle back"]],
  "Assisted Pull-Up": [["machine"], ["lats"], ["biceps", "middle back"]],
  "Lateral Raise": [["dumbbell"], ["shoulders"], []],
  "Bicep Curl": [["dumbbell"], ["biceps"], ["forearms"]],
  "Hammer Curl": [["dumbbell"], ["biceps"], ["forearms"]],
  "Tricep Pushdown": [["cable"], ["triceps"], []],
  "Overhead Tricep Extension": [["cable"], ["triceps"], []],
  "Hack Squat": [["machine"], ["quadriceps"], ["glutes"]],
  "Leg Press": [["machine"], ["quadriceps"], ["glutes", "hamstrings"]],
  "Romanian Deadlift": [["barbell"], ["hamstrings"], ["glutes", "lower back"]],
  "Leg Extension": [["machine"], ["quadriceps"], []],
  "Seated Leg Curl": [["machine"], ["hamstrings"], []],
  "Calf Raise": [["machine"], ["calves"], []],
};

const PLAN_NAME = "Upper / Lower, 4 days";

const { values: args } = parseArgs({
  options: {
    url: { type: "string" },
    email: { type: "string" },
    name: { type: "string" },
    "partner-email": { type: "string" },
    signup: { type: "boolean", default: false },
  },
});

const password = process.env.BRO_GYM_PASSWORD;
if (!args.url || !args.email || !password) {
  console.error(
    "Usage: BRO_GYM_PASSWORD=... node scripts/bro-gym/seed-split.mjs --url <app url> --email <email> [--partner-email <email>] [--signup --name <name>]",
  );
  process.exit(1);
}
const base = args.url.replace(/\/$/, "");
let cookie = "";
let myId = null;

async function call(method, path, body, { form, allow404 } = {}) {
  const headers = { Origin: base, Cookie: cookie };
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers,
    body: payload,
  });
  const setCookies = res.headers.getSetCookie?.() ?? [];
  if (setCookies.length) {
    const jar = new Map(
      cookie
        .split("; ")
        .filter(Boolean)
        .map((c) => [c.split("=")[0], c]),
    );
    for (const c of setCookies) {
      const pair = c.split(";")[0];
      jar.set(pair.split("=")[0], pair);
    }
    cookie = [...jar.values()].join("; ");
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (allow404 && res.status === 404) return null;
  if (!res.ok) {
    throw new Error(
      `${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`,
    );
  }
  return data;
}

function localDay(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function signIn() {
  if (args.signup) {
    try {
      await call("POST", "/auth/sign-up/email", {
        email: args.email,
        password,
        name: args.name || args.email,
      });
      console.log(`Created account ${args.email}`);
      return;
    } catch (err) {
      if (!/already|exists|422/i.test(String(err))) throw err;
    }
  }
  await call("POST", "/auth/sign-in/email", { email: args.email, password });
  console.log(`Signed in as ${args.email}`);
}

async function ensureExercise(name) {
  const found = await call(
    "GET",
    `/exercises/search?searchTerm=${encodeURIComponent(name)}`,
  );
  const list = Array.isArray(found) ? found : (found?.exercises ?? []);
  // Only this account's own copy: a partner's shared exercises show up in
  // search too, and a plan must point at exercises its owner can edit.
  const match = list.find(
    (e) =>
      e.user_id === myId && e.name?.trim().toLowerCase() === name.toLowerCase(),
  );
  if (match) return match.id;
  const [equipment, primary, secondary] = EXERCISES[name];
  const form = new FormData();
  form.append(
    "exerciseData",
    JSON.stringify({
      name,
      category: "strength",
      source: "custom",
      modality: "weight_reps",
      calories_per_hour: 300,
      equipment,
      primary_muscles: primary,
      secondary_muscles: secondary,
      is_custom: true,
      shared_with_public: false,
    }),
  );
  const created = await call("POST", "/exercises", undefined, { form });
  console.log(`  + exercise ${name}`);
  return created.id;
}

function presetBody(day, exerciseIds) {
  return {
    name: day.name,
    description: "bro-gym split",
    is_public: false,
    workout_format: "standard",
    exercises: day.exercises.map(([name, sets, low, high], index) => ({
      exercise_id: exerciseIds[name],
      sort_order: index,
      // Double progression: start at the low end of the range, add weight
      // once every set reaches the top.
      progression_mode: "rep_goal",
      rep_goal: high,
      increment_type: "weight",
      increment_value: 2.5,
      sets: Array.from({ length: sets }, (_, i) => ({
        set_number: i + 1,
        set_type: "Working Set",
        reps: low,
        weight: null,
        notes: `${low}-${high} reps`,
      })),
    })),
  };
}

async function ensurePresets(exerciseIds) {
  const existing = await call("GET", "/workout-presets?limit=100");
  const presets = Array.isArray(existing)
    ? existing
    : (existing?.presets ?? []);
  const ids = {};
  for (const day of SPLIT) {
    const body = presetBody(day, exerciseIds);
    const match = presets.find(
      (p) => p.user_id === myId && p.name === day.name,
    );
    if (match) {
      await call("PUT", `/workout-presets/${match.id}`, body);
      ids[day.name] = match.id;
      console.log(`  = preset ${day.name} (updated)`);
    } else {
      const created = await call("POST", "/workout-presets", body);
      ids[day.name] = created.id;
      console.log(`  + preset ${day.name}`);
    }
  }
  return ids;
}

async function ensurePlan(presetIds) {
  const plans = (await call("GET", "/workout-plan-templates")) ?? [];
  const body = {
    plan_name: PLAN_NAME,
    description: "Upper A, Lower A, Upper B, Lower B. Four sessions a week.",
    schedule_type: "sequential",
    entry_mode: "prompt",
    is_active: true,
    start_date: localDay(),
    currentClientDate: localDay(),
    assignments: SPLIT.map((day, index) => ({
      // Sessions are numbered from 1; 0 is stored as "no session".
      session_index: index + 1,
      session_name: day.name,
      workout_preset_id: presetIds[day.name],
      sort_order: index,
    })),
  };
  const match = plans.find((p) => p.plan_name === PLAN_NAME);
  if (match) {
    // Keep the original start date so the rotation does not reset.
    body.start_date = match.start_date
      ? String(match.start_date).slice(0, 10)
      : body.start_date;
    await call("PUT", `/workout-plan-templates/${match.id}`, body);
    console.log(`  = plan "${PLAN_NAME}" (updated)`);
  } else {
    await call("POST", "/workout-plan-templates", body);
    console.log(`  + plan "${PLAN_NAME}"`);
  }
}

async function ensurePartnerAccess(partnerEmail) {
  const ownerId = myId;
  const found = await call(
    "GET",
    `/identity/users/find-by-email?email=${encodeURIComponent(partnerEmail)}`,
    undefined,
    { allow404: true },
  );
  if (!found?.userId) {
    console.log(
      `  ! ${partnerEmail} has no account yet; run this again after they sign up`,
    );
    return;
  }
  const grants = (await call("GET", "/identity/family-access")) ?? [];
  const mine = grants.find(
    (g) => g.owner_user_id === ownerId && g.family_user_id === found.userId,
  );
  // Only what the Us page reads: reports (workouts, charts). Nothing else.
  const access_permissions = {
    can_manage_diary: false,
    can_view_food_library: false,
    can_view_exercise_library: false,
    can_manage_checkin: false,
    can_view_reports: true,
    can_manage_medications: false,
    can_manage_symptoms: false,
    share_external_providers: false,
  };
  const body = {
    owner_user_id: ownerId,
    family_user_id: found.userId,
    family_email: partnerEmail,
    access_permissions,
    access_end_date: null,
    status: "active",
  };
  if (mine) {
    await call("PUT", `/identity/family-access/${mine.id}`, {
      ...body,
      is_active: true,
    });
    console.log(`  = View Reports access for ${partnerEmail} (updated)`);
  } else {
    await call("POST", "/identity/family-access", body);
    console.log(`  + View Reports access for ${partnerEmail}`);
  }
}

await signIn();
myId = (await call("GET", "/auth/get-session"))?.user?.id;
if (!myId) throw new Error("Signed in, but the session has no user id.");
const exerciseIds = {};
for (const name of Object.keys(EXERCISES)) {
  exerciseIds[name] = await ensureExercise(name);
}
const presetIds = await ensurePresets(exerciseIds);
await ensurePlan(presetIds);
if (args["partner-email"]) await ensurePartnerAccess(args["partner-email"]);
console.log("Done.");
