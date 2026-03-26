import {
  createInitialState,
  getTickMs,
  queueDirection,
  serializePosition,
  stepGame,
  togglePause
} from "./gameLogic.js";

const board = document.querySelector("#board");
const scoreValue = document.querySelector("#score");
const sectorSizeValue = document.querySelector("#sector-size");
const statusValue = document.querySelector("#status");
const message = document.querySelector("#message");
const pauseButton = document.querySelector("#pause-button");
const restartButton = document.querySelector("#restart-button");
const controlButtons = Array.from(document.querySelectorAll("[data-direction]"));

let state = createInitialState();
let tickTimeoutId = null;

function buildBoard(gridSize) {
  if (Number(board.dataset.gridSize) === gridSize) {
    return;
  }

  board.dataset.gridSize = String(gridSize);
  board.style.gridTemplateColumns = `repeat(${gridSize}, minmax(0, 1fr))`;
  board.replaceChildren();

  const fragment = document.createDocumentFragment();

  for (let index = 0; index < gridSize * gridSize; index += 1) {
    const cell = document.createElement("div");
    cell.className = "cell";
    fragment.append(cell);
  }

  board.append(fragment);
}

function render() {
  buildBoard(state.gridSize);

  const snakePositions = new Set(state.snake.map((segment) => serializePosition(segment)));
  const headPosition = serializePosition(state.snake[0]);
  const planetsByPosition = new Map(
    state.planets.map((planet) => [serializePosition(planet), planet])
  );
  const blackHoleWarningPositions = new Set(
    state.blackHoleWarnings.map((warning) => serializePosition(warning))
  );
  const blackHolePositions = new Set(
    state.blackHoles.map((blackHole) => serializePosition(blackHole))
  );

  Array.from(board.children).forEach((cell, index) => {
    const x = index % state.gridSize;
    const y = Math.floor(index / state.gridSize);
    const positionKey = serializePosition({ x, y });

    cell.className = "cell";

    if (blackHoleWarningPositions.has(positionKey)) {
      cell.classList.add("black-hole-warning");
    }

    if (blackHolePositions.has(positionKey)) {
      cell.classList.add("black-hole");
    }

    if (planetsByPosition.has(positionKey)) {
      cell.classList.add("planet", "planet-blue");
    }

    if (snakePositions.has(positionKey)) {
      cell.classList.add("snake");
    }

    if (positionKey === headPosition) {
      cell.classList.add("head");
    }
  });

  scoreValue.textContent = String(state.score);
  sectorSizeValue.textContent = `${state.gridSize} x ${state.gridSize}`;
  statusValue.textContent = formatStatus(state.status);
  message.textContent = getMessage();
  pauseButton.textContent = state.status === "paused" ? "Resume" : "Pause";
}

function formatStatus(status) {
  if (status === "game-over") {
    return "Game Over";
  }

  return status[0].toUpperCase() + status.slice(1);
}

function getMessage() {
  if (state.status === "paused") {
    return "Paused. Press space to resume.";
  }

  if (state.status === "game-over") {
    return "Game over. Press space or restart to launch a new run.";
  }

  return "Collect blue planets, avoid black holes, and watch for blinking warning cells.";
}

function setDirection(direction) {
  state = queueDirection(state, direction);
  render();
}

function restartGame() {
  state = createInitialState();
  render();
  scheduleNextTick();
  board.focus();
}

function tick() {
  state = stepGame(state);
  render();
  scheduleNextTick();
}

function scheduleNextTick() {
  window.clearTimeout(tickTimeoutId);

  if (state.status !== "running") {
    tickTimeoutId = null;
    return;
  }

  tickTimeoutId = window.setTimeout(tick, getTickMs(state.score));
}

function handleKeydown(event) {
  const directionMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "up",
    W: "up",
    s: "down",
    S: "down",
    a: "left",
    A: "left",
    d: "right",
    D: "right"
  };

  if (event.key === " ") {
    event.preventDefault();

    if (state.status === "game-over") {
      restartGame();
      return;
    }

    state = togglePause(state);
    render();
    scheduleNextTick();
    return;
  }

  const direction = directionMap[event.key];
  if (!direction) {
    return;
  }

  event.preventDefault();
  setDirection(direction);
}

render();
scheduleNextTick();
board.focus();

window.addEventListener("keydown", handleKeydown);
restartButton.addEventListener("click", restartGame);
pauseButton.addEventListener("click", () => {
  state = togglePause(state);
  render();
  scheduleNextTick();
  board.focus();
});
controlButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setDirection(button.dataset.direction);
    board.focus();
  });
});
