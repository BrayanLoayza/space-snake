export const GRID_SIZE = 21;
export const INITIAL_DIRECTION = "right";
export const BASE_TICK_MS = 160;
export const MIN_TICK_MS = 70;
export const SPEED_STEP_MS = 6;
export const PLANET_COUNT = 4;
export const BLACK_HOLE_COUNT = 3;
export const BLACK_HOLE_WARNING_MS = 3000;
export const BLACK_HOLE_ACTIVE_MS = 5000;
export const INITIAL_SNAKE_LENGTH = 3;

const PLANET_ENERGY = 2;

const DIRECTION_VECTORS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

const OPPOSITE_DIRECTIONS = {
  up: "down",
  down: "up",
  left: "right",
  right: "left"
};

export function createInitialSnake() {
  const startY = Math.floor(GRID_SIZE / 2);

  return [
    { x: 2, y: startY },
    { x: 1, y: startY },
    { x: 0, y: startY }
  ];
}

export function createInitialState(random = Math.random) {
  const snake = createInitialSnake();
  const blackHoleWarnings = refillBlackHoleWarnings([], snake, [], random);

  return {
    gridSize: GRID_SIZE,
    snake,
    direction: INITIAL_DIRECTION,
    pendingDirection: INITIAL_DIRECTION,
    planets: refillPlanets([], snake, getBlackHoleCells(blackHoleWarnings), random),
    blackHoleWarnings,
    blackHoles: [],
    score: 0,
    status: "running"
  };
}

export function getTickMs(score) {
  return Math.max(MIN_TICK_MS, BASE_TICK_MS - score * SPEED_STEP_MS);
}

export function queueDirection(state, nextDirection) {
  if (!DIRECTION_VECTORS[nextDirection]) {
    return state;
  }

  const blockedDirection = OPPOSITE_DIRECTIONS[state.direction];

  if (nextDirection === blockedDirection && state.snake.length > 1) {
    return state;
  }

  return {
    ...state,
    pendingDirection: nextDirection
  };
}

export function togglePause(state) {
  if (state.status === "game-over") {
    return state;
  }

  return {
    ...state,
    status: state.status === "paused" ? "running" : "paused"
  };
}

export function stepGame(state, random = Math.random) {
  if (state.status !== "running") {
    return state;
  }

  const direction = getResolvedDirection(state.direction, state.pendingDirection);
  const nextHead = wrapPosition(getNextHead(state.snake[0], direction));
  const planetIndex = state.planets.findIndex((planet) => positionsEqual(nextHead, planet));
  const atePlanet = planetIndex >= 0;
  const collisionBody = atePlanet ? state.snake : state.snake.slice(0, -1);

  if (hitsSnake(nextHead, collisionBody) || hitsPosition(nextHead, state.blackHoles)) {
    return {
      ...state,
      direction,
      pendingDirection: direction,
      status: "game-over"
    };
  }

  const nextSnake = [nextHead, ...state.snake];

  if (!atePlanet) {
    nextSnake.pop();
  }

  const nextScore = state.score + (atePlanet ? PLANET_ENERGY : 0);
  const survivingPlanets = atePlanet
    ? state.planets.filter((_, index) => index !== planetIndex)
    : state.planets;
  const blackHoleCycle = advanceBlackHoleCycle(
    state.blackHoleWarnings,
    state.blackHoles,
    nextSnake,
    survivingPlanets,
    random
  );
  const nextPlanets = refillPlanets(
    survivingPlanets,
    nextSnake,
    [...blackHoleCycle.blackHoles, ...getBlackHoleCells(blackHoleCycle.blackHoleWarnings)],
    random
  );

  return {
    ...state,
    snake: nextSnake,
    direction,
    pendingDirection: direction,
    planets: nextPlanets,
    blackHoleWarnings: blackHoleCycle.blackHoleWarnings,
    blackHoles: blackHoleCycle.blackHoles,
    score: nextScore
  };
}

export function advanceBlackHoleCycle(blackHoleWarnings, blackHoles, snake, planets, random = Math.random) {
  const nextWarnings = [];
  const nextBlackHoles = [];

  blackHoles.forEach((blackHole) => {
    if (blackHole.ticksRemaining > 1) {
      nextBlackHoles.push({
        ...blackHole,
        ticksRemaining: blackHole.ticksRemaining - 1
      });
    }
  });

  blackHoleWarnings.forEach((warning) => {
    if (warning.ticksRemaining > 1) {
      nextWarnings.push({
        ...warning,
        ticksRemaining: warning.ticksRemaining - 1
      });
    } else {
      nextBlackHoles.push({
        x: warning.x,
        y: warning.y,
        ticksRemaining: getBlackHoleActiveTicks(0)
      });
    }
  });

  return {
    blackHoleWarnings: refillBlackHoleWarnings(
      nextWarnings,
      snake,
      [...planets, ...nextBlackHoles],
      random
    ),
    blackHoles: nextBlackHoles
  };
}

export function refillPlanets(planets, snake, blockedPositions, random = Math.random) {
  if (planets.length >= PLANET_COUNT) {
    return planets;
  }

  const needed = PLANET_COUNT - planets.length;
  const positions = placeItems(snake, [...blockedPositions, ...planets], needed, random);
  return [...planets, ...createPlanets(positions)];
}

export function refillBlackHoleWarnings(warnings, snake, blockedPositions, random = Math.random) {
  if (warnings.length >= BLACK_HOLE_COUNT) {
    return warnings;
  }

  const needed = BLACK_HOLE_COUNT - warnings.length;
  const positions = placeItems(snake, [...blockedPositions, ...warnings], needed, random);
  return [
    ...warnings,
    ...positions.map((position) => ({
      ...position,
      ticksRemaining: getBlackHoleWarningTicks(0)
    }))
  ];
}

export function createPlanets(positions) {
  return positions.map((position) => ({
    ...position,
    kind: "planet-blue",
    energy: PLANET_ENERGY
  }));
}

export function placeItems(snake, blockedPositions = [], count, random = Math.random) {
  const occupied = new Set([
    ...snake.map((segment) => serializePosition(segment)),
    ...blockedPositions.map((position) => serializePosition(position))
  ]);
  const availableCells = [];

  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const key = serializePosition({ x, y });
      if (!occupied.has(key)) {
        availableCells.push({ x, y });
      }
    }
  }

  if (availableCells.length === 0) {
    return [];
  }

  const items = [];
  const available = [...availableCells];
  const total = Math.min(count, available.length);

  for (let index = 0; index < total; index += 1) {
    const randomIndex = Math.floor(random() * available.length);
    const [item] = available.splice(randomIndex, 1);
    items.push(item);
  }

  return items;
}

export function getResolvedDirection(currentDirection, pendingDirection) {
  const blockedDirection = OPPOSITE_DIRECTIONS[currentDirection];

  if (pendingDirection === blockedDirection) {
    return currentDirection;
  }

  return pendingDirection;
}

export function getNextHead(head, direction) {
  const vector = DIRECTION_VECTORS[direction];
  return {
    x: head.x + vector.x,
    y: head.y + vector.y
  };
}

export function wrapPosition(position) {
  return {
    x: (position.x + GRID_SIZE) % GRID_SIZE,
    y: (position.y + GRID_SIZE) % GRID_SIZE
  };
}

export function hitsSnake(position, snake) {
  return snake.some((segment) => positionsEqual(segment, position));
}

export function hitsPosition(position, positions) {
  return positions.some((item) => positionsEqual(position, item));
}

export function getBlackHoleCells(warnings) {
  return warnings.map((warning) => ({ x: warning.x, y: warning.y }));
}

export function positionsEqual(a, b) {
  return Boolean(a && b) && a.x === b.x && a.y === b.y;
}

export function serializePosition(position) {
  return `${position.x},${position.y}`;
}

export function getBlackHoleWarningTicks(score) {
  return Math.max(1, Math.ceil(BLACK_HOLE_WARNING_MS / getTickMs(score)));
}

export function getBlackHoleActiveTicks(score) {
  return Math.max(1, Math.ceil(BLACK_HOLE_ACTIVE_MS / getTickMs(score)));
}
