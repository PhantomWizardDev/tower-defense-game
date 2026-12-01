/**
 * Program Name: script.js
 * Author: [REDACTED]
 * Course: CIDS 325
 * Date: 11/30/2026
 * Assignment #2
 *
 * Description:
 * Implements the game state, 10x10 grid rendering, tower placement,
 * wave spawning, Manhattan-distance combat, localStorage persistence,
 * and reset logic for the Tower Defense web game.
 *
 * Notice: The comments in this file were writted with the help of
 * Google Gemini. All comments were verified by a human.
 */

//Initial Game State
let game = {
    gold: 100,
    wave: 1,
    lives: 20,
    archerCount: 0,
    cannonCount: 0,
    selectedTower: null,
    towers: [],
    enemies: [],
    waveInProgress: false,
    gameCompleted: false
};

// Get elements from DOM
const goldDisplay = document.getElementById("gold");
const waveDisplay = document.getElementById("wave");
const livesDisplay = document.getElementById("lives");
const goalStatus = document.getElementById("goalStatus");
const milestoneStatus = document.getElementById("milestoneStatus");
const archerCountDisplay = document.getElementById("archerCount");
const cannonCountDisplay = document.getElementById("cannonCount");
const archerButton = document.getElementById("archerButton");
const cannonButton = document.getElementById("cannonButton");
const startWaveButton = document.getElementById("startWaveButton");
const resetButton = document.getElementById("resetButton");
const saveStatus = document.getElementById("saveStatus");
const gameBoard = document.getElementById("gameBoard");

let boardCells = [];
// Ordered cell indices forming the enemy route from top-left to bottom-right
let pathIndices = [0, 1, 2, 12, 22, 32, 33, 34, 44, 54, 64, 63, 
    62, 72, 82, 92, 93, 94, 95,96, 97, 98, 99];
let spawnTimer = null;
let enemiesToSpawn = 0;

//---------------------
// Board and UI Rendering
//---------------------

/**
 * Builds the 100-cell game board, marks path tiles, attaches click
 * handlers to each cell, and restores any placed towers.
 */
function createBoard() {
    gameBoard.innerHTML = "";
    boardCells = [];
    for (let i = 0; i < 100; i++) {
        let cell = document.createElement("div");
        cell.classList.add("cell");

        if (pathIndices.includes(i)) {
            cell.classList.add("path");
        }

        cell.addEventListener("click", function() {
            handleCellClick(i);
        });

        gameBoard.appendChild(cell);
        boardCells.push(cell);
    }
    redrawTowers();
}

/**
 * Synchronizes HUD counters, unlock states, victory messaging, and
 * wave button availability with the current game state.
 */
function updateDisplay() {
    goldDisplay.textContent = "Gold: " + game.gold;
    waveDisplay.textContent = "Wave: " + game.wave;
    livesDisplay.textContent = "Lives: " + game.lives;
    archerCountDisplay.textContent = "Archer Towers: " + game.archerCount;
    cannonCountDisplay.textContent = "Cannon Towers: " + game.cannonCount;

    if (game.wave >= 3) {
        cannonButton.disabled = false;
        milestoneStatus.textContent = "Milestone: Cannons Unlocked!";
    } else {
        cannonButton.disabled = true;
        milestoneStatus.textContent =
            "Milestone: Reach Wave 3 to unlock Cannons.";
    }

    if (game.gameCompleted) {
        goalStatus.textContent = "Victory! You successfully completed Wave 10!";
        startWaveButton.disabled = true;
        startWaveButton.textContent = "Game Completed";
    } else if (game.wave === 10 && game.waveInProgress) {
        goalStatus.textContent = "Final Wave in Progress!";
    } else {
        goalStatus.textContent = "Goal: Survive Wave 10!";
    }

    saveGame();
}

/**
 * Clears non-path cells before drawing placed towers so stale tower
 * classes and labels do not linger after a board refresh.
 */
function redrawTowers() {
    for (let i = 0; i < boardCells.length; i++) {
        if (!pathIndices.includes(i)) {
            boardCells[i].className = "cell";
            boardCells[i].textContent = "";
        }
    }

    for (let t of game.towers) {
        let cell = boardCells[t.index];
        if (t.type === "archer") {
            cell.classList.add("tower-archer");
            cell.textContent = "A";
        } else if (t.type === "cannon") {
            cell.classList.add("tower-cannon");
            cell.textContent = "C";
        }
    }
}

/**
 * Resets path cells to remove prior enemy markers, then renders each
 * active enemy's remaining health on its current grid tile.
 */
function renderEnemies() {
    for (let i = 0; i < boardCells.length; i++) {
        if (pathIndices.includes(i)) {
            boardCells[i].className = "cell path";
            boardCells[i].textContent = "";
        }
    }

    for (let enemy of game.enemies) {
        let cellIndex = pathIndices[enemy.pathIndex];
        if (cellIndex !== undefined) {
            let cell = boardCells[cellIndex];
            cell.classList.add("enemy");
            cell.textContent = enemy.hp;
        }
    }
}

/**
 * Updates the save status message and color-codes it for success or error.
 *
 * @param {string} message Status text to display to the player
 * @param {boolean} isOk True for a positive confirmation, false otherwise
 */
function showStatus(message, isOk) {
    saveStatus.textContent = message;
    if (isOk) {
        saveStatus.style.color = "#4ade80";
    } else {
        saveStatus.style.color = "#f87171";
    }
}

//---------------------
// Tower Placement and Math
//---------------------

/**
 * Places the currently selected tower on a clicked buildable tile if
 * the player has enough gold and no tower already occupies that cell.
 *
 * @param {number} index Grid cell index (0 through 99) selected by click
 */
function handleCellClick(index) {
    if (pathIndices.includes(index)) {
        return;
    }

    for (let t of game.towers) {
        if (t.index === index) {
            return;
        }
    }

    if (game.selectedTower === "archer" && game.gold >= 50) {
        game.gold = game.gold - 50;
        game.archerCount++;
        game.towers.push({
            index: index,
            type: "archer",
            range: 2,
            damage: 1,
            cooldown: 0
        });
        game.selectedTower = null;
        archerButton.textContent = "Select Archer Tower (50 Gold)";
        redrawTowers();
        updateDisplay();
    } else if (game.selectedTower === "cannon" && game.gold >= 150) {
        game.gold = game.gold - 150;
        game.cannonCount++;
        game.towers.push({
            index: index,
            type: "cannon",
            range: 2,
            damage: 2,
            cooldown: 0
        });
        game.selectedTower = null;
        cannonButton.textContent = "Select Cannon Tower (150 Gold)";
        redrawTowers();
        updateDisplay();
    }
}

/**
 * Computes Manhattan (taxicab) distance between two 10x10 grid cells.
 *
 * @param {number} towerCellIndex Grid index of the attacking tower
 * @param {number} enemyCellIndex Grid index of the target enemy
 * @returns {number} Sum of horizontal and vertical grid step distances
 */
function getDistance(towerCellIndex, enemyCellIndex) {
    let tRow = Math.floor(towerCellIndex / 10);
    let tCol = towerCellIndex % 10;
    let eRow = Math.floor(enemyCellIndex / 10);
    let eCol = enemyCellIndex % 10;
    return Math.abs(tRow - eRow) + Math.abs(tCol - eCol);
}

//---------------------
// Wave and Combat Loop
//---------------------

/**
 * Spawns one enemy at the start of the path with wave-scaled health
 * and decrements the remaining spawn queue for the active wave.
 */
function spawnEnemy() {
    game.enemies.push({
        pathIndex: 0,
        hp: 2 + game.wave,
        maxHp: 2 + game.wave
    });
    enemiesToSpawn--;
    renderEnemies();
}

/**
 * Starts the current wave by spawning the first enemy immediately to
 * prevent a one-tick empty-wave check, then scheduling remaining spawns.
 */
function startWave() {
    if (game.waveInProgress || game.gameCompleted) {
        return;
    }
    game.waveInProgress = true;
    startWaveButton.disabled = true;

    enemiesToSpawn = 3 + game.wave * 2;
    spawnEnemy();

    if (spawnTimer !== null) {
        clearInterval(spawnTimer);
    }

    spawnTimer = setInterval(function() {
        if (enemiesToSpawn > 0) {
            spawnEnemy();
        } else {
            clearInterval(spawnTimer);
            spawnTimer = null;
        }
    }, 1000);

    updateDisplay();
}

/**
 * Advances active enemies along the path, resolves tower attacks and
 * cooldowns, awards gold for defeated enemies, and checks wave victory.
 */
function gameLoop() {
    // Iterate backward so splicing enemies that exit the path does not skip items
    for (let i = game.enemies.length - 1; i >= 0; i--) {
        let enemy = game.enemies[i];
        enemy.pathIndex++;

        if (enemy.pathIndex >= pathIndices.length) {
            game.lives--;
            game.enemies.splice(i, 1);
            if (game.lives <= 0) {
                alert("Game Over! You ran out of lives.");
                resetGame();
                return;
            }
            updateDisplay();
        }
    }

    for (let t of game.towers) {
        let currentCooldown = t.cooldown || 0;
        if (currentCooldown > 0) {
            t.cooldown = currentCooldown - 1;
            continue;
        }

        if (t.type === "archer") {
            let targetIndex = -1;
            let furthestPathIndex = -1;

            // Prioritize the enemy furthest along the path within range
            for (let i = 0; i < game.enemies.length; i++) {
                let enemy = game.enemies[i];
                let enemyCellIndex = pathIndices[enemy.pathIndex];
                if (enemyCellIndex === undefined) {
                    continue;
                }

                let distance = getDistance(t.index, enemyCellIndex);
                if (distance <= t.range && enemy.pathIndex > furthestPathIndex) {
                    furthestPathIndex = enemy.pathIndex;
                    targetIndex = i;
                }
            }

            if (targetIndex !== -1) {
                game.enemies[targetIndex].hp =
                    game.enemies[targetIndex].hp - t.damage;
            }
        } else if (t.type === "cannon") {
            // Cannons hit all enemies in range at once, then skip two ticks
            let hitAny = false;
            for (let i = 0; i < game.enemies.length; i++) {
                let enemy = game.enemies[i];
                let enemyCellIndex = pathIndices[enemy.pathIndex];
                if (enemyCellIndex === undefined) {
                    continue;
                }

                let distance = getDistance(t.index, enemyCellIndex);
                if (distance <= t.range) {
                    enemy.hp = enemy.hp - t.damage;
                    hitAny = true;
                }
            }

            if (hitAny) {
                t.cooldown = 2;
            }
        }
    }

    for (let i = game.enemies.length - 1; i >= 0; i--) {
        if (game.enemies[i].hp <= 0) {
            game.gold = game.gold + 15;
            game.enemies.splice(i, 1);
            updateDisplay();
        }
    }

    renderEnemies();

    // Require both active enemies and queued spawns to be zero before ending wave
    if (
        game.waveInProgress &&
        game.enemies.length === 0 &&
        enemiesToSpawn === 0
    ) {
        game.waveInProgress = false;

        if (game.wave >= 10) {
            game.gameCompleted = true;
        } else {
            game.wave++;
            game.gold = game.gold + 40;
            startWaveButton.disabled = false;
        }
        updateDisplay();
    }
}

//---------------------
// Persistence and Reset
//---------------------

/**
 * Cancels any pending spawn timer, clears saved storage, restores
 * initial stats and UI labels, and redraws a fresh board.
 */
function resetGame() {
    if (spawnTimer !== null) {
        clearInterval(spawnTimer);
        spawnTimer = null;
    }
    enemiesToSpawn = 0;
    localStorage.removeItem("towerDefenseSave");
    game.gold = 100;
    game.wave = 1;
    game.lives = 20;
    game.archerCount = 0;
    game.cannonCount = 0;
    game.selectedTower = null;
    game.towers = [];
    game.enemies = [];
    game.waveInProgress = false;
    game.gameCompleted = false;
    startWaveButton.disabled = false;
    startWaveButton.textContent = "Start Wave";
    goalStatus.textContent = "Goal: Survive Wave 10!";
    archerButton.textContent = "Select Archer Tower (50 Gold)";
    cannonButton.textContent = "Select Cannon Tower (150 Gold)";
    createBoard();
    updateDisplay();
    showStatus("Game reset successfully.", true);
}

/**
 * Serializes the current game object to localStorage and updates the
 * auto-save status indicator.
 */
function saveGame() {
    let saveString = JSON.stringify(game);
    localStorage.setItem("towerDefenseSave", saveString);
    showStatus("Progress saves automatically.", true);
}

/**
 * Loads saved game state from localStorage if present and normalizes
 * fields on towers restored from earlier save versions.
 */
function loadGame() {
    let savedData = localStorage.getItem("towerDefenseSave");
    if (savedData !== null) {
        let loadedGame = JSON.parse(savedData);
        game.gold = loadedGame.gold;
        game.wave = loadedGame.wave;
        game.lives = loadedGame.lives;
        game.archerCount = loadedGame.archerCount;
        game.cannonCount = loadedGame.cannonCount;
        game.towers = loadedGame.towers || [];
        for (let t of game.towers) {
            if (t.cooldown === undefined) {
                t.cooldown = 0;
            }
        }
        game.gameCompleted = loadedGame.gameCompleted || false;
        if (game.gameCompleted) {
            startWaveButton.disabled = true;
            startWaveButton.textContent = "Game Completed";
        }
    }
}

//---------------------
// Event Listeners and Startup
//---------------------

archerButton.addEventListener("click", function() {
    game.selectedTower = "archer";
    archerButton.textContent = "Click an open cell to place!";
    cannonButton.textContent = "Select Cannon Tower (150 Gold)";
});

cannonButton.addEventListener("click", function() {
    if (game.wave >= 3) {
        game.selectedTower = "cannon";
        cannonButton.textContent = "Click an open cell to place!";
        archerButton.textContent = "Select Archer Tower (50 Gold)";
    }
});

startWaveButton.addEventListener("click", startWave);
resetButton.addEventListener("click", resetGame);

loadGame();
createBoard();
updateDisplay();

setInterval(gameLoop, 1000);