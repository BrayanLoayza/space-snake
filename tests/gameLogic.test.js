import test from "node:test";
import assert from "node:assert/strict";

import {
  BASE_TICK_MS,
  BLACK_HOLE_ACTIVE_MS,
  BLACK_HOLE_COUNT,
  BLACK_HOLE_WARNING_MS,
  GRID_SIZE,
  MIN_TICK_MS,
  PLANET_COUNT,
  createInitialState,
  createPlanets,
  getBlackHoleActiveTicks,
  getBlackHoleWarningTicks,
  getTickMs,
  placeItems,
  stepGame
} from "../src/gameLogic.js";

function sequenceRandom(values, fallback = 0.99) {
  let index = 0;

  return () => {
    if (index < values.length) {
      const value = values[index];
      index += 1;
      return value;
    }

    return fallback;
  };
}

function createState(overrides = {}) {
  return {
    gridSize: GRID_SIZE,
    snake: [{ x: 2, y: 2 }],
    direction: "right",
    pendingDirection: "right",
    planets: [],
    blackHoleWarnings: [],
    blackHoles: [],
    score: 0,
    status: "running",
    ...overrides
  };
}

test("snake moves one cell in the current direction", () => {
  const state = createInitialState(() => 0.99);
  const nextState = stepGame(state, () => 0.99);

  assert.deepEqual(nextState.snake[0], { x: 3, y: 10 });
  assert.equal(nextState.score, 0);
});

test("snake grows and score increments after eating a blue planet", () => {
  const state = createState({
    snake: [
      { x: 3, y: 4 },
      { x: 2, y: 4 },
      { x: 1, y: 4 }
    ],
    planets: [
      { x: 4, y: 4, kind: "planet-blue", energy: 2 },
      { x: 10, y: 10, kind: "planet-blue", energy: 2 }
    ]
  });

  const nextState = stepGame(state, sequenceRandom([0, 0.99]));

  assert.equal(nextState.score, 2);
  assert.equal(nextState.snake.length, 4);
  assert.equal(nextState.planets.length, PLANET_COUNT);
});

test("snake wraps across the board edges", () => {
  const state = createState({
    snake: [{ x: GRID_SIZE - 1, y: 0 }],
    planets: [{ x: 0, y: 0, kind: "planet-blue", energy: 2 }]
  });

  const nextState = stepGame(state, () => 0.99);

  assert.deepEqual(nextState.snake[0], { x: 0, y: 0 });
  assert.equal(nextState.score, 2);
});

test("placeItems avoids occupied cells", () => {
  const items = placeItems(
    [{ x: 0, y: 0 }],
    [{ x: 1, y: 0 }, { x: 2, y: 0 }],
    3,
    () => 0
  );

  assert.deepEqual(items, [{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 }]);
});

test("moving into the tail cell is allowed when the tail also moves", () => {
  const state = createState({
    snake: [
      { x: 3, y: 2 },
      { x: 3, y: 3 },
      { x: 2, y: 3 },
      { x: 2, y: 2 }
    ],
    direction: "up",
    pendingDirection: "left",
    planets: [{ x: 10, y: 10, kind: "planet-blue", energy: 2 }]
  });

  const nextState = stepGame(state, () => 0.99);

  assert.equal(nextState.status, "running");
  assert.deepEqual(nextState.snake[0], { x: 2, y: 2 });
});

test("game speed increases as the score grows", () => {
  assert.equal(getTickMs(0), BASE_TICK_MS);
  assert.equal(getTickMs(5), BASE_TICK_MS - 30);
  assert.equal(getTickMs(100), MIN_TICK_MS);
});

test("crashing into an active black hole ends the game", () => {
  const state = createState({
    snake: [{ x: 3, y: 3 }],
    blackHoles: [{ x: 4, y: 3, ticksRemaining: 3 }]
  });

  const nextState = stepGame(state, () => 0.99);

  assert.equal(nextState.status, "game-over");
});

test("black hole warnings turn into active black holes after the warning period", () => {
  const state = createState({
    blackHoleWarnings: [{ x: 5, y: 5, ticksRemaining: 1 }],
    blackHoles: []
  });

  const nextState = stepGame(state, () => 0.99);

  assert.equal(nextState.blackHoleWarnings.some((warning) => warning.x === 5 && warning.y === 5), false);
  assert.equal(nextState.blackHoles.some((blackHole) => blackHole.x === 5 && blackHole.y === 5), true);
});

test("active black holes expire after their lifetime", () => {
  const state = createState({
    blackHoleWarnings: [],
    blackHoles: [{ x: 5, y: 5, ticksRemaining: 1 }]
  });

  const nextState = stepGame(state, () => 0.99);

  assert.equal(nextState.blackHoles.some((blackHole) => blackHole.x === 5 && blackHole.y === 5), false);
});

test("created planets are always blue", () => {
  const planets = createPlanets([{ x: 1, y: 1 }, { x: 2, y: 2 }]);

  assert.equal(planets.every((planet) => planet.kind === "planet-blue"), true);
  assert.equal(planets.every((planet) => planet.energy === 2), true);
});

test("initial state uses a fixed 21x21 board with planets and black hole warnings", () => {
  const state = createInitialState(() => 0.99);

  assert.equal(state.gridSize, GRID_SIZE);
  assert.equal(state.planets.length, PLANET_COUNT);
  assert.equal(state.blackHoleWarnings.length, BLACK_HOLE_COUNT);
  assert.equal(state.blackHoles.length, 0);
  assert.equal(getBlackHoleWarningTicks(0), Math.ceil(BLACK_HOLE_WARNING_MS / BASE_TICK_MS));
  assert.equal(getBlackHoleActiveTicks(0), Math.ceil(BLACK_HOLE_ACTIVE_MS / BASE_TICK_MS));
});
