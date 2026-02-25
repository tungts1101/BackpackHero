// ============================================================
// Weapon Hero - Game Template (2D) - ECS Pattern
// ============================================================

// ============================================================
// ECS - Entity Component System
// ============================================================

class Entity {
    constructor() {
        this.id = Math.random();
        this.components = new Map();
        this.group = new THREE.Group();
    }

    addComponent(component) {
        this.components.set(component.constructor.name, component);
        component.entity = this;
        return this;
    }

    getComponent(componentClass) {
        return this.components.get(componentClass.name);
    }

    hasComponent(componentClass) {
        return this.components.has(componentClass.name);
    }
}

// ============================================================
// Components
// ============================================================

class Transform {
    constructor(x = 0, y = 0, z = 0) {
        this.position = new THREE.Vector3(x, y, z);
        this.scale = new THREE.Vector3(1, 1, 1);
        this.rotation = new THREE.Euler(0, 0, 0);
    }
}

class Sprite {
    constructor(meshes = []) {
        this.meshes = meshes; // Array of THREE.Mesh objects
    }
}

class Animator {
    constructor() {
        this.time = 0;
        this.isAnimating = true;
    }
}

class Stats {
    constructor(health = 30, defense = 0, attack = 0) {
        this.maxHealth = health;
        this.health = health;
        this.defense = defense;
        this.attack = attack;
    }
}

class Enemy {
    constructor() {
        this.speed = 0.8; // Moderate speed
        this.knockbackForce = 0; // Current knockback velocity
        this.stunCounter = 0; // Frames remaining for stun
    }
}

class Projectile {
    constructor(startX, startY, targetX, targetY, item) {
        this.startX = startX;
        this.startY = startY;
        this.targetX = targetX;
        this.targetY = targetY;
        this.item = item;
        this.distanceTraveled = 0;
        this.totalDistance = Math.sqrt(
            Math.pow(targetX - startX, 2) + Math.pow(targetY - startY, 2)
        );
        this.speed = 5; // Pixels per frame
        this.color = item.color || 0xFFD700; // Use item's color
    }
}

class Item {
    constructor(type = 'weapon', width = 1, height = 1, damage = 0, armor = 0, healing = 0, uses = Infinity, color = 0xFFD700) {
        this.type = type; // 'weapon', 'armor', 'potion'
        this.width = width;
        this.height = height;
        this.rotation = 0; // 0 or 90 degrees
        this.damage = damage;
        this.armor = armor;
        this.healing = healing;
        this.uses = uses; // Number of times weapon can be used
        this.gridX = -1; // Position in backpack grid
        this.gridY = -1;
        this.attackCooldown = 60; // Frames between attacks (60 = 1 second at 60fps)
        this.attackCounter = 0; // Current counter for this weapon
        this.color = color; // Color for projectiles (hex)
    }

    getWidth() {
        return this.rotation === 0 ? this.width : this.height;
    }

    getHeight() {
        return this.rotation === 0 ? this.height : this.width;
    }

    rotate() {
        this.rotation = this.rotation === 0 ? 90 : 0;
    }
}

// ============================================================
// Systems
// ============================================================

class System {
    constructor(game) {
        this.game = game;
    }

    update(deltaTime) {
        // Override in subclasses
    }
}

class RenderSystem extends System {
    update() {
        for (const entity of this.game.entities) {
            if (entity.hasComponent(Transform) && entity.hasComponent(Sprite)) {
                const transform = entity.getComponent(Transform);
                const sprite = entity.getComponent(Sprite);

                // Update entity group transform
                entity.group.position.copy(transform.position);
                entity.group.scale.copy(transform.scale);
                entity.group.rotation.copy(transform.rotation);

                // Ensure meshes are in the group
                sprite.meshes.forEach(mesh => {
                    if (!entity.group.children.includes(mesh)) {
                        entity.group.add(mesh);
                    }
                });
            }
        }
    }
}

class AnimationSystem extends System {
    update(deltaTime) {
        for (const entity of this.game.entities) {
            if (entity.hasComponent(Animator) && entity.hasComponent(Sprite)) {
                const animator = entity.getComponent(Animator);
                const sprite = entity.getComponent(Sprite);

                if (!animator.isAnimating) continue;

                animator.time += 0.05;

                // Animate legs (children 2 and 3)
                if (sprite.meshes.length > 3) {
                    const leftLeg = sprite.meshes[2];
                    const rightLeg = sprite.meshes[3];

                    const legRotation = Math.sin(animator.time) * 0.1;
                    leftLeg.rotation.z = legRotation;
                    rightLeg.rotation.z = -legRotation;
                }
            }
        }
    }
}

class EnemySystem extends System {
    update() {
        for (const entity of this.game.entities) {
            if (entity.hasComponent(Enemy) && entity.hasComponent(Transform)) {
                const enemy = entity.getComponent(Enemy);
                const transform = entity.getComponent(Transform);
                const character = this.game.character;

                if (!character) continue;

                const charTransform = character.getComponent(Transform);

                // Apply knockback if present
                if (enemy.knockbackForce !== 0) {
                    transform.position.x += enemy.knockbackForce;
                    enemy.knockbackForce *= 0.85; // Decay knockback
                    if (Math.abs(enemy.knockbackForce) < 0.1) {
                        enemy.knockbackForce = 0;
                    }
                }

                // Update stun counter
                if (enemy.stunCounter > 0) {
                    enemy.stunCounter--;
                }

                // Only move if not stunned
                if (enemy.stunCounter <= 0) {
                    // Move towards character
                    if (transform.position.x > charTransform.position.x) {
                        transform.position.x -= enemy.speed;
                    }
                }

                // Check collision with character
                if (Math.abs(transform.position.x - charTransform.position.x) < 60) {
                    const charStats = character.getComponent(Stats);
                    if (charStats) {
                        charStats.health -= 2;
                    }
                    // Mark for removal
                    entity.isDead = true;
                }
            }
        }

        // Remove dead enemies
        this.game.entities = this.game.entities.filter(e => !e.isDead);
    }
}

class CombatSystem extends System {
    constructor(game) {
        super(game);
    }

    update() {
        const character = this.game.character;
        if (!character) return;

        const charStats = character.getComponent(Stats);
        const backpack = this.game.backpack;

        if (!charStats || !backpack) return;

        // Find weapons in backpack and attack enemies
        const weaponsToRemove = [];
        
        for (let i = 0; i < backpack.items.length; i++) {
            const item = backpack.items[i];
            if (item.type === 'weapon' && item.gridX !== -1) {
                // Increment this weapon's attack counter
                item.attackCounter++;

                // Only shoot if cooldown is complete
                if (item.attackCounter >= item.attackCooldown) {
                    item.attackCounter = 0; // Reset counter

                    // Find first target to shoot
                    for (const entity of this.game.entities) {
                        if (entity.hasComponent(Enemy)) {
                            const enemy = entity.getComponent(Enemy);
                            if (!enemy.targetedThisFrame) {
                                const charTransform = character.getComponent(Transform);
                                const enemyTransform = entity.getComponent(Transform);
                                
                                // Create projectile
                                const projectile = new Projectile(
                                    charTransform.position.x,
                                    charTransform.position.y,
                                    enemyTransform.position.x,
                                    enemyTransform.position.y,
                                    item
                                );
                                this.game.projectiles.push({
                                    projectile: projectile,
                                    item: item,
                                    enemy: entity,
                                    damage: charStats.attack + item.damage
                                });

                                enemy.targetedThisFrame = true;

                                // Decrease weapon usage
                                if (item.uses !== Infinity) {
                                    item.uses--;
                                    if (item.uses <= 0) {
                                        weaponsToRemove.push(i);
                                    }
                                    // Update UI to show remaining uses
                                    backpack.updateUI();
                                }

                                break; // Only shoot one enemy per weapon per shot
                            }
                        }
                    }
                }
            }
        }

        // Remove depleted weapons (in reverse order to maintain indices)
        for (let i = weaponsToRemove.length - 1; i >= 0; i--) {
            const itemIndex = weaponsToRemove[i];
            const item = backpack.items[itemIndex];
            backpack.removeItem(item);
        }

        // Reset targeting
        for (const entity of this.game.entities) {
            if (entity.hasComponent(Enemy)) {
                const enemy = entity.getComponent(Enemy);
                enemy.targetedThisFrame = false;
            }
        }
    }
}

class ProjectileSystem extends System {
    update() {
        const projectilesToRemove = [];

        for (let i = 0; i < this.game.projectiles.length; i++) {
            const projectileData = this.game.projectiles[i];
            const projectile = projectileData.projectile;
            const enemy = projectileData.enemy;

            // Move projectile at constant speed
            projectile.distanceTraveled += projectile.speed;

            if (projectile.distanceTraveled >= projectile.totalDistance) {
                // Hit target
                const damage = projectileData.damage;
                const enemyComponent = enemy.getComponent(Enemy);
                const enemyTransform = enemy.getComponent(Transform);
                if (enemyComponent) {
                    enemyComponent.health -= damage;
                    // Apply knockback
                    enemyComponent.knockbackForce = -15; // Push enemy back
                    enemyComponent.stunCounter = 10; // Stun for 10 frames
                    if (enemyComponent.health <= 0) {
                        enemy.isDead = true;
                    }
                }
                projectilesToRemove.push(i);
            }
        }

        // Remove hit projectiles (in reverse order)
        for (let i = projectilesToRemove.length - 1; i >= 0; i--) {
            this.game.projectiles.splice(projectilesToRemove[i], 1);
        }

        // Remove dead enemies
        this.game.entities = this.game.entities.filter(e => !e.isDead);
    }
}

// ============================================================
// UI Components
// ============================================================

class Inventory {
    constructor(game) {
        this.game = game;
        this.items = [];
        this.container = null;
        this.itemsContainer = null;

        this.createUI();
        this.initializeItems();
    }

    createUI() {
        this.container = document.createElement('div');
        this.container.id = 'inventory';
        this.container.style.cssText = `
            position: absolute;
            left: 20px;
            bottom: 20px;
            background: rgba(0, 0, 0, 0.7);
            padding: 10px;
            border: 2px solid #FF6B35;
            border-radius: 5px;
            font-family: Arial, sans-serif;
            max-width: 180px;
        `;

        const title = document.createElement('div');
        title.style.cssText = `
            color: #FF6B35;
            font-weight: bold;
            margin-bottom: 10px;
            font-size: 14px;
        `;
        title.textContent = 'Inventory';
        this.container.appendChild(title);

        this.itemsContainer = document.createElement('div');
        this.itemsContainer.id = 'inventory-items';
        this.itemsContainer.style.cssText = `
            display: flex;
            flex-direction: column;
            gap: 5px;
        `;
        this.container.appendChild(this.itemsContainer);

        document.body.appendChild(this.container);
    }

    initializeItems() {
        // Add example items to inventory
        const swordSizes = [[1, 1], [1, 2], [2, 2]];
        const randomSize = swordSizes[Math.floor(Math.random() * swordSizes.length)];
        const sword = new Item('weapon', randomSize[0], randomSize[1], 10, 0, 0, 50, 0xFFD700); // Gold
        this.addItem(sword);

        // Add second weapon (Axe) with higher damage
        const axeSizes = [[1, 1], [1, 2]];
        const randomAxeSize = axeSizes[Math.floor(Math.random() * axeSizes.length)];
        const axe = new Item('weapon', randomAxeSize[0], randomAxeSize[1], 18, 0, 0, 40, 0xFF4500); // Orange-red
        this.addItem(axe);

        const armorSizes = [[1, 1], [2, 1], [2, 2]];
        const randomArmorSize = armorSizes[Math.floor(Math.random() * armorSizes.length)];
        const armor = new Item('armor', randomArmorSize[0], randomArmorSize[1], 0, 5, 0, Infinity);
        this.addItem(armor);

        const potion = new Item('potion', 1, 1, 0, 0, 15, 1);
        this.addItem(potion);

        const potion2 = new Item('potion', 1, 1, 0, 0, 15, 1);
        this.addItem(potion2);
    }

    addItem(item) {
        this.items.push(item);
        this.updateUI();
    }

    removeItem(item) {
        const idx = this.items.indexOf(item);
        if (idx > -1) {
            this.items.splice(idx, 1);
        }
        this.updateUI();
    }

    updateUI() {
        this.itemsContainer.innerHTML = '';

        for (let i = 0; i < this.items.length; i++) {
            const item = this.items[i];
            const itemDiv = document.createElement('div');
            itemDiv.className = 'inventory-item';
            itemDiv.dataset.itemIndex = i;
            itemDiv.draggable = true;
            itemDiv.style.cssText = `
                background: ${this.getItemColor(item)};
                border: 1px solid #FF6B35;
                border-radius: 3px;
                padding: 8px;
                cursor: move;
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 12px;
                color: #fff;
                user-select: none;
            `;

            const icon = document.createElement('span');
            icon.textContent = this.getItemIcon(item);
            icon.style.fontSize = '16px';
            itemDiv.appendChild(icon);

            const info = document.createElement('span');
            let infoText = `${item.type} (${item.getWidth()}×${item.getHeight()})`;
            if (item.type === 'weapon' && item.uses !== Infinity) {
                infoText += ` [${item.uses}]`;
            }
            info.textContent = infoText;
            itemDiv.appendChild(info);

            // Drag events
            itemDiv.addEventListener('dragstart', (e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('itemIndex', i);
                e.dataTransfer.setData('source', 'inventory');
            });

            this.itemsContainer.appendChild(itemDiv);
        }
    }

    getItemIcon(item) {
        switch (item.type) {
            case 'weapon': return '🗡️';
            case 'armor': return '🛡️';
            case 'potion': return '🧪';
            default: return '📦';
        }
    }

    getItemColor(item) {
        switch (item.type) {
            case 'weapon': return 'rgba(255, 107, 53, 0.5)';
            case 'armor': return 'rgba(100, 150, 255, 0.5)';
            case 'potion': return 'rgba(100, 255, 100, 0.5)';
            default: return 'rgba(255, 255, 255, 0.2)';
        }
    }
}

class Backpack {
    constructor(game, gridCols = 4, gridRows = 4, cellSize = 64) {
        this.game = game;
        this.gridCols = gridCols;
        this.gridRows = gridRows;
        this.cellSize = cellSize;
        this.items = [];
        this.grid = Array(gridRows).fill(null).map(() => Array(gridCols).fill(false));
        this.container = null;
        this.cells = [];
        this.draggedItem = null;
        this.dragOffset = { x: 0, y: 0 };

        this.createUI();
    }

    createUI() {
        this.container = document.createElement('div');
        this.container.id = 'backpack';
        this.container.style.cssText = `
            position: absolute;
            left: 50%;
            top: 65%;
            transform: translateX(-50%);
            display: grid;
            grid-template-columns: repeat(${this.gridCols}, ${this.cellSize}px);
            gap: 2px;
            background: rgba(0, 0, 0, 0.7);
            padding: 10px;
            border: 2px solid #228B22;
            border-radius: 5px;
            font-family: Arial, sans-serif;
        `;

        for (let y = 0; y < this.gridRows; y++) {
            for (let x = 0; x < this.gridCols; x++) {
                const cell = document.createElement('div');
                cell.className = 'backpack-cell';
                cell.dataset.x = x;
                cell.dataset.y = y;
                cell.style.cssText = `
                    width: ${this.cellSize}px;
                    height: ${this.cellSize}px;
                    background: rgba(255, 255, 255, 0.1);
                    border: 1px solid #228B22;
                    border-radius: 3px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 20px;
                `;
                this.container.appendChild(cell);
                this.cells.push({ element: cell, x: x, y: y });
            }
        }

        // Add drag and drop events
        this.container.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            this.container.style.background = 'rgba(0, 0, 0, 0.9)';
        });

        this.container.addEventListener('drop', (e) => {
            e.preventDefault();
            this.container.style.background = 'rgba(0, 0, 0, 0.7)';
            this.handleDrop(e);
        });

        this.container.addEventListener('dragleave', (e) => {
            if (e.target === this.container) {
                this.container.style.background = 'rgba(0, 0, 0, 0.7)';
            }
        });

        document.body.appendChild(this.container);
    }

    handleDrop(event) {
        const source = event.dataTransfer.getData('source');
        const itemIndex = parseInt(event.dataTransfer.getData('itemIndex'));

        const rect = this.container.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;

        const gridX = Math.floor((x - 10) / (this.cellSize + 2));
        const gridY = Math.floor((y - 10) / (this.cellSize + 2));

        if (gridX < 0 || gridX >= this.gridCols || gridY < 0 || gridY >= this.gridRows) return;

        if (source === 'inventory') {
            const item = this.game.inventory.items[itemIndex];
            if (item) {
                this.game.inventory.removeItem(item);
                this.items.push(item);
                this.placeItem(item, gridX, gridY);
            }
        } else if (source === 'backpack') {
            const item = this.items[itemIndex];
            if (item) {
                this.placeItem(item, gridX, gridY);
            }
        }
    }

    canPlaceItem(item, gridX, gridY) {
        const width = item.getWidth();
        const height = item.getHeight();

        if (gridX < 0 || gridY < 0 || gridX + width > this.gridCols || gridY + height > this.gridRows) {
            return false;
        }

        for (let y = gridY; y < gridY + height; y++) {
            for (let x = gridX; x < gridX + width; x++) {
                if (this.grid[y][x]) {
                    return false;
                }
            }
        }

        return true;
    }

    placeItem(item, gridX, gridY) {
        if (!this.canPlaceItem(item, gridX, gridY)) {
            return false;
        }

        const width = item.getWidth();
        const height = item.getHeight();

        // Remove from previous position
        if (item.gridX !== -1) {
            for (let y = item.gridY; y < item.gridY + item.getHeight(); y++) {
                for (let x = item.gridX; x < item.gridX + item.getWidth(); x++) {
                    this.grid[y][x] = false;
                }
            }
        }

        // Place at new position
        item.gridX = gridX;
        item.gridY = gridY;

        for (let y = gridY; y < gridY + height; y++) {
            for (let x = gridX; x < gridX + width; x++) {
                this.grid[y][x] = true;
            }
        }

        this.updateCharacterStats();

        // Consume potions immediately after placing
        if (item.type === 'potion' && item.uses > 0) {
            item.uses--;
            if (item.uses <= 0) {
                this.removeItem(item);
                return true;
            }
        }

        this.updateUI();
        return true;
    }

    removeItem(item) {
        if (item.gridX === -1) return;

        for (let y = item.gridY; y < item.gridY + item.getHeight(); y++) {
            for (let x = item.gridX; x < item.gridX + item.getWidth(); x++) {
                this.grid[y][x] = false;
            }
        }

        item.gridX = -1;
        item.gridY = -1;

        // Remove item completely (no return to inventory)
        const idx = this.items.indexOf(item);
        if (idx > -1) {
            this.items.splice(idx, 1);
        }

        this.updateCharacterStats();
        this.updateUI();
    }

    updateCharacterStats() {
        const character = this.game.character;
        if (!character) return;

        const stats = character.getComponent(Stats);
        if (!stats) return;

        // Reset to defaults
        stats.health = stats.maxHealth;
        stats.attack = 0;
        stats.defense = 0;

        // Apply bonuses from placed items
        for (const item of this.items) {
            if (item.gridX !== -1) {
                if (item.type === 'potion') {
                    stats.health = Math.min(stats.health + item.healing, stats.maxHealth);
                } else if (item.type === 'weapon') {
                    stats.attack += item.damage;
                } else if (item.type === 'armor') {
                    stats.defense += item.armor;
                }
            }
        }
    }

    updateUI() {
        // Clear all cells
        this.cells.forEach(cellData => {
            const cell = cellData.element;
            cell.innerHTML = '';
            cell.style.background = 'rgba(255, 255, 255, 0.1)';
            cell.draggable = false;
            cell.onmouseenter = null;
            cell.onmouseleave = null;
        });

        // Draw placed items
        for (let itemIdx = 0; itemIdx < this.items.length; itemIdx++) {
            const item = this.items[itemIdx];
            if (item.gridX === -1) continue;

            const width = item.getWidth();
            const height = item.getHeight();

            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const idx = (item.gridY + y) * this.gridCols + (item.gridX + x);
                    if (idx < this.cells.length) {
                        const cellData = this.cells[idx];
                        const cell = cellData.element;
                        cell.style.background = this.getItemColor(item);
                        cell.draggable = true;

                        // Add hover effect
                        cell.onmouseenter = () => {
                            cell.style.opacity = '0.8';
                        };
                        cell.onmouseleave = () => {
                            cell.style.opacity = '1';
                        };

                        if (x === 0 && y === 0) {
                            const icon = this.getItemIcon(item);
                            cell.innerHTML = icon;
                            
                            // Show usage for weapons
                            if (item.type === 'weapon' && item.uses !== Infinity) {
                                cell.innerHTML += `<div style="font-size: 8px; position: relative; top: -4px;">${item.uses}</div>`;
                            }

                            // Add dragstart listener only to the first cell
                            cell.addEventListener('dragstart', (e) => {
                                e.stopPropagation();
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('itemIndex', itemIdx);
                                e.dataTransfer.setData('source', 'backpack');
                            }, { once: false });
                        }
                    }
                }
            }
        }
    }

    getItemColor(item) {
        switch (item.type) {
            case 'weapon': return 'rgba(255, 107, 53, 0.6)';
            case 'armor': return 'rgba(100, 150, 255, 0.6)';
            case 'potion': return 'rgba(100, 255, 100, 0.6)';
            default: return 'rgba(255, 255, 255, 0.2)';
        }
    }

    getItemIcon(item) {
        switch (item.type) {
            case 'weapon': return '🗡️';
            case 'armor': return '🛡️';
            case 'potion': return '🧪';
            default: return '📦';
        }
    }
}

// ============================================================
// Game
// ============================================================

class Game {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.entities = [];
        this.systems = [];
        this.projectiles = [];
        this.projectileGroup = null;
        this.character = null;
        this.inventory = null;
        this.backpack = null;
        this.statsDiv = null;
        this.enemySpawnTimer = 0;
        this.enemySpawnRate = 120; // Spawn every 2 seconds (120 frames at ~60fps)
        this.totalEnemiesSpawned = 0; // Track total enemies spawned
        this.maxEnemies = 30; // Maximum enemies for this level

        this.init();
    }

    /**
     * Initialize the game
     */
    init() {
        this.setupScene();
        this.setupCamera();
        this.setupRenderer();
        this.setupSystems();
        this.setupGame();
        this.setupEventListeners();
        this.animate();
    }

    /**
     * Setup the scene
     */
    setupScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xffffff);
    }

    /**
     * Setup orthographic camera for 2D
     */
    setupCamera() {
        const width = window.innerWidth;
        const height = window.innerHeight;

        this.camera = new THREE.OrthographicCamera(
            width / -2,
            width / 2,
            height / 2,
            height / -2,
            0.1,
            1000
        );
        this.camera.position.z = 10;
    }

    /**
     * Setup the renderer
     */
    setupRenderer() {
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        document.body.appendChild(this.renderer.domElement);
    }

    /**
     * Setup ECS systems
     */
    setupSystems() {
        this.systems.push(new AnimationSystem(this));
        this.systems.push(new EnemySystem(this));
        this.systems.push(new CombatSystem(this));
        this.systems.push(new ProjectileSystem(this));
        this.systems.push(new RenderSystem(this));
    }

    /**
     * Setup game objects and elements
     */
    setupGame() {
        this.createEnvironment();
        this.createCharacter();
        this.inventory = new Inventory(this);
        this.backpack = new Backpack(this, 4, 4, 64);
        this.setupEnemySpawning();
        this.setupUI();
    }

    /**
     * Create environment (sky, grass, ground)
     */
    createEnvironment() {
        const width = window.innerWidth;
        const height = window.innerHeight;

        // Sky layer (top half, blue)
        const skyGeometry = new THREE.PlaneGeometry(width, height / 2);
        const skyMaterial = new THREE.MeshBasicMaterial({ color: 0x87CEEB });
        const sky = new THREE.Mesh(skyGeometry, skyMaterial);
        sky.position.set(0, height / 4, 0);
        this.scene.add(sky);

        // Grass line separator (green)
        const grassGeometry = new THREE.PlaneGeometry(width, 10);
        const grassMaterial = new THREE.MeshBasicMaterial({ color: 0x228B22 });
        const grass = new THREE.Mesh(grassGeometry, grassMaterial);
        grass.position.set(0, 0, 1);
        this.scene.add(grass);

        // Ground layer (bottom half, brown)
        const groundGeometry = new THREE.PlaneGeometry(width, height / 2);
        const groundMaterial = new THREE.MeshBasicMaterial({ color: 0x8B4513 });
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.position.set(0, -height / 4, 2);
        this.scene.add(ground);

        // Create projectile group
        this.projectileGroup = new THREE.Group();
        this.scene.add(this.projectileGroup);
    }

    /**
     * Create character using ECS
     */
    createCharacter() {
        const character = new Entity();

        // Body
        const bodyGeometry = new THREE.PlaneGeometry(40, 60);
        const bodyMaterial = new THREE.MeshBasicMaterial({ color: 0xFF6B35 });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.z = 3;

        // Head
        const headGeometry = new THREE.PlaneGeometry(25, 25);
        const headMaterial = new THREE.MeshBasicMaterial({ color: 0xFFDBB5 });
        const head = new THREE.Mesh(headGeometry, headMaterial);
        head.position.set(0, 35, 4);

        // Left leg
        const leftLegGeometry = new THREE.PlaneGeometry(12, 35);
        const legMaterial = new THREE.MeshBasicMaterial({ color: 0x2E5090 });
        const leftLeg = new THREE.Mesh(leftLegGeometry, legMaterial);
        leftLeg.position.set(-15, -35, 3.5);

        // Right leg
        const rightLegGeometry = new THREE.PlaneGeometry(12, 35);
        const rightLeg = new THREE.Mesh(rightLegGeometry, legMaterial);
        rightLeg.position.set(15, -35, 3.5);

        // Add components
        character.addComponent(new Transform(-window.innerWidth / 3.5, 52.5, 0));
        character.addComponent(new Sprite([body, head, leftLeg, rightLeg]));
        character.addComponent(new Animator());
        character.addComponent(new Stats(30, 0, 0));

        // Add to scene and entities
        this.scene.add(character.group);
        this.entities.push(character);
        this.character = character;
    }

    /**
     * Setup enemy spawning
     */
    setupEnemySpawning() {
        this.enemySpawnTimer = 0;
        this.enemySpawnRate = 60; // Spawn every 1 second (60 frames at ~60fps)
    }

    /**
     * Setup UI elements (stats display)
     */
    setupUI() {
        const statsDiv = document.createElement('div');
        statsDiv.id = 'stats';
        statsDiv.style.cssText = `
            position: absolute;
            left: 20px;
            top: 20px;
            background: rgba(0, 0, 0, 0.7);
            padding: 15px;
            border: 2px solid #228B22;
            border-radius: 5px;
            color: #fff;
            font-family: Arial, sans-serif;
            font-size: 16px;
            line-height: 1.6;
        `;
        this.statsDiv = statsDiv;
        document.body.appendChild(statsDiv);
    }

    /**
     * Spawn an enemy
     */
    spawnEnemy() {
        const enemy = new Entity();

        // Simple enemy visual (red square)
        const enemyGeometry = new THREE.PlaneGeometry(35, 40);
        const enemyMaterial = new THREE.MeshBasicMaterial({ color: 0xFF0000 });
        const enemyMesh = new THREE.Mesh(enemyGeometry, enemyMaterial);

        // Add components
        enemy.addComponent(new Transform(window.innerWidth / 2.5, 10, 5));
        enemy.addComponent(new Sprite([enemyMesh]));
        enemy.addComponent(new Enemy());

        // Custom health for enemies
        const enemyComp = enemy.getComponent(Enemy);
        enemyComp.health = 5;

        // Add to scene and entities
        this.scene.add(enemy.group);
        this.entities.push(enemy);
    }

    /**
     * Setup event listeners
     */
    setupEventListeners() {
        window.addEventListener('resize', () => this.onWindowResize());
    }

    /**
     * Handle window resize
     */
    onWindowResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;

        this.camera.left = width / -2;
        this.camera.right = width / 2;
        this.camera.top = height / 2;
        this.camera.bottom = height / -2;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(width, height);
    }

    /**
     * Update game
     */
    update() {
        // Spawn enemies (limited to maxEnemies)
        if (this.totalEnemiesSpawned < this.maxEnemies) {
            this.enemySpawnTimer++;
            if (this.enemySpawnTimer >= this.enemySpawnRate) {
                this.spawnEnemy();
                this.totalEnemiesSpawned++;
                this.enemySpawnTimer = 0;
            }
        }

        // Update systems
        for (const system of this.systems) {
            system.update();
        }

        // Render projectiles
        this.renderProjectiles();

        // Update UI
        if (this.character && this.statsDiv) {
            const stats = this.character.getComponent(Stats);
            this.statsDiv.innerHTML = `
                <div>❤️ Health: ${stats.health}</div>
                <div>⚔️ Attack: ${stats.attack}</div>
                <div>🛡️ Defense: ${stats.defense}</div>
                <div>Enemies: ${this.entities.filter(e => e.hasComponent(Enemy)).length}</div>
                <div>Projectiles: ${this.projectiles.length}</div>
            `;
        }

        // Check if character is dead
        if (this.character) {
            const stats = this.character.getComponent(Stats);
            if (stats && stats.health <= 0) {
                this.statsDiv.innerHTML = '<div style="color: #ff0000;">GAME OVER</div>';
            }
        }
    }

    /**
     * Render projectiles
     */
    renderProjectiles() {
        // Clear old projectiles
        this.projectileGroup.children.slice().forEach(child => {
            this.projectileGroup.remove(child);
        });

        // Draw projectiles
        for (const projectileData of this.projectiles) {
            const projectile = projectileData.projectile;
            
            // Calculate progress based on distance traveled
            const progress = Math.min(projectile.distanceTraveled / projectile.totalDistance, 1.0);
            
            // Interpolate position
            const x = projectile.startX + (projectile.targetX - projectile.startX) * progress;
            const y = projectile.startY + (projectile.targetY - projectile.startY) * progress;

            // Create projectile mesh
            const geometry = new THREE.PlaneGeometry(15, 15);
            const material = new THREE.MeshBasicMaterial({ color: projectile.color });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(x, y, 5);
            this.projectileGroup.add(mesh);
        }
    }

    /**
     * Animation loop
     */
    animate() {
        requestAnimationFrame(() => this.animate());

        this.update();

        this.renderer.render(this.scene, this.camera);
    }
}

// Start the game when the page loads
window.addEventListener('DOMContentLoaded', () => {
    const game = new Game();
});
