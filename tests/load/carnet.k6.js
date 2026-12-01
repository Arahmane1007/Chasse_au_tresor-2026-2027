import { check, sleep } from "k6";
import { SharedArray } from "k6/data";
import execution from "k6/execution";
import http from "k6/http";

const teamCount = 300;
const validationCount = 50;
const opaqueToken = /^[A-Za-z0-9_-]{43}$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const localOrigin = /^http:\/\/127\.0\.0\.1(?::[1-9][0-9]{0,4})?$/;
const httpsOrigin = /^https:\/\/(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::[1-9][0-9]{0,4})?$/;

function loadManifest() {
  let manifest;
  try {
    manifest = JSON.parse(open(__ENV.LOAD_MANIFEST));
  } catch {
    throw new Error("Indique un manifeste de charge lisible avec LOAD_MANIFEST.");
  }
  const { version, baseUrl, origin, editionId, editionSlug, reference, teams, validations } = manifest || {};
  const local = localOrigin.test(origin) && (baseUrl === "http://app:3000" || baseUrl === origin);
  const https = httpsOrigin.test(origin) && baseUrl === origin;
  if ((!local && !https) || baseUrl !== __ENV.LOAD_BASE_URL || origin !== __ENV.LOAD_ORIGIN) {
    throw new Error("Les origines de la cible et du manifeste doivent correspondre.");
  }
  if (version !== 1 || !uuid.test(editionId) || !/^charge-[0-9a-f]{12}$/.test(editionSlug)
    || !Array.isArray(teams) || teams.length !== teamCount
    || !Array.isArray(validations) || validations.length !== validationCount) {
    throw new Error("Manifeste incompatible avec cette recette de charge.");
  }

  const teamIds = new Set();
  const sessionTokens = new Set();
  for (const team of teams) {
    if (!uuid.test(team?.id) || !Array.isArray(team.tokens) || team.tokens.length !== 2
      || team.tokens.some((token) => typeof token !== "string" || !opaqueToken.test(token))) {
      throw new Error("Un compte équipe ou une session est invalide dans le manifeste.");
    }
    teamIds.add(team.id);
    team.tokens.forEach((token) => sessionTokens.add(token));
  }
  if (teamIds.size !== teamCount || sessionTokens.size !== teamCount * 2) {
    throw new Error("Les équipes et les sessions du manifeste doivent être distinctes.");
  }

  const referenceIndex = teams.findIndex((team) => team.id === reference?.teamId);
  const validationTeams = new Set();
  const riddleIds = new Set();
  for (const validation of validations) {
    if (!Number.isInteger(validation?.teamIndex) || !teams[validation.teamIndex] || validation.teamIndex === referenceIndex
      || !uuid.test(validation.riddleId) || typeof validation.answer !== "string" || !validation.answer
      || validation.answer.length > 256 || typeof validation.clue !== "string" || !validation.clue) {
      throw new Error("Un cas de validation est invalide dans le manifeste.");
    }
    validationTeams.add(validation.teamIndex);
    riddleIds.add(validation.riddleId);
  }
  if (validationTeams.size !== validationCount || riddleIds.size !== validationCount) {
    throw new Error("Les validations doivent porter sur des équipes et des énigmes distinctes.");
  }
  if (referenceIndex < 0 || !uuid.test(reference.fragmentId) || typeof reference.fragment !== "string" || !reference.fragment) {
    throw new Error("Le carnet de référence est absent du manifeste.");
  }
  return [{ baseUrl, origin, editionSlug, reference, referenceIndex }, ...teams, ...validations];
}

function integerOption(name, fallback, min, max) {
  const raw = __ENV[name] ?? String(fallback);
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} doit être un entier entre ${min} et ${max}.`);
  }
  return value;
}

const entries = new SharedArray("carnets de charge", loadManifest);
const { baseUrl, origin, editionSlug, reference, referenceIndex } = entries[0];
const url = `${baseUrl}/api/jeu?edition=${editionSlug}`;
const phaseSeconds = integerOption("PHASE_SECONDS", 30, 1, 600);
const checkDelay = integerOption("CHECK_DELAY_MS", 250, 0, 5000);

const peakSeconds = 3;
const normalStart = peakSeconds + 1;

function readScenario(rate, start, duration, devices) {
  return {
    executor: "constant-arrival-rate",
    exec: "readNotebook",
    rate,
    timeUnit: "1s",
    startTime: `${start}s`,
    duration: `${duration}s`,
    preAllocatedVUs: Math.ceil(rate * 0.75),
    maxVUs: rate * 2,
    gracefulStop: "5s",
    env: { DEVICES: String(devices) },
  };
}

export const options = {
  batch: 2,
  batchPerHost: 2,
  throw: true,
  systemTags: ["status", "method", "name", "scenario", "expected_response"],
  summaryTrendStats: ["avg", "med", "p(95)", "p(99)", "max"],
  scenarios: {
    ouverture: readScenario(100, 0, peakSeconds, teamCount),
    lectures_60: readScenario(60, normalStart, phaseSeconds, teamCount),
    lectures_120: readScenario(120, normalStart + phaseSeconds, phaseSeconds, teamCount * 2),
    validations: {
      executor: "per-vu-iterations",
      exec: "validateConcurrently",
      startTime: `${normalStart + Math.floor(phaseSeconds / 2)}s`,
      vus: validationCount,
      iterations: 1,
      maxDuration: "20s",
      gracefulStop: "0s",
    },
  },
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate==0"],
    dropped_iterations: ["count==0"],
    "iterations{scenario:validations}": [`count==${validationCount}`],
    "http_req_duration{scenario:ouverture}": ["p(95)<500"],
    "http_req_duration{scenario:lectures_60}": ["p(95)<500"],
    "http_req_duration{scenario:lectures_120}": ["p(95)<500"],
  },
};

function teamAt(index) {
  return entries[1 + index];
}

function readParams(token) {
  return {
    headers: { Cookie: `piste_session=${token}`, Origin: origin },
    redirects: 0,
    timeout: "5s",
    tags: { name: "lecture-carnet" },
  };
}

function jsonResponse(response) {
  if (response?.status !== 200) return null;
  try {
    return response.json();
  } catch {
    return null;
  }
}

function read(token) {
  try {
    return jsonResponse(http.get(url, readParams(token)));
  } catch {
    return null;
  }
}

export function setup() {
  const book = read(teamAt(referenceIndex).tokens[0]);
  if (book?.editionStatus !== "in_progress" || book.finale !== "arrived" || !Array.isArray(book.fragments)
    || !book.fragments.some(({ id, fragment }) => id === reference.fragmentId && fragment === reference.fragment)) {
    throw new Error("Le carnet de référence n’a pas été retrouvé sur la cible.");
  }
  for (let index = 0; index < validationCount; index++) {
    const { teamIndex, riddleId } = entries[1 + teamCount + index];
    const before = read(teamAt(teamIndex).tokens[0]);
    if (!Array.isArray(before?.clues) || before.clues.some(({ id }) => id === riddleId)) {
      throw new Error("Les carnets de validation doivent être accessibles et leurs énigmes encore non résolues.");
    }
  }
}

export function readNotebook() {
  const device = execution.scenario.iterationInTest % Number(__ENV.DEVICES);
  const team = teamAt(device % teamCount);
  const book = read(team.tokens[Math.floor(device / teamCount)]);
  check(book, {
    "carnet de l’édition active": (value) => value?.editionStatus === "in_progress"
      && Array.isArray(value.clues) && Array.isArray(value.fragments),
  });
}

export function validateConcurrently() {
  const validation = entries[1 + teamCount + execution.scenario.iterationInTest];
  const { tokens } = teamAt(validation.teamIndex);
  const body = JSON.stringify({ action: "answer", riddleId: validation.riddleId, answer: validation.answer });
  let results = [];
  try {
    results = http.batch(tokens.map((token) => {
      const params = readParams(token);
      params.headers["Content-Type"] = "application/json";
      params.tags.name = "validation-enigme";
      return { method: "POST", url, body, params };
    })).map(jsonResponse);
  } catch {
    // Le contrôle ci-dessous enregistre les réponses manquantes comme des erreurs.
  }
  check(results, {
    "les deux validations confirment le même indice": ([first, second]) => first?.ok === true
      && second?.ok === true && first.clue === validation.clue && second.clue === validation.clue,
  });

  if (checkDelay) sleep(checkDelay / 1000);
  for (const token of tokens) {
    check(read(token), {
      "un seul indice attendu après validation": (book) => {
        if (!Array.isArray(book?.clues)) return false;
        const clues = book.clues.filter(({ id }) => id === validation.riddleId);
        return clues.length === 1 && clues[0].clue === validation.clue;
      },
    });
  }
}
