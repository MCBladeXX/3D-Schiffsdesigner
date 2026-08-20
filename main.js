// --- 1. SCHRITT: GRAFIK & PHYSIK INITIALISIEREN ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xaaccff);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 8, 15);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const light = new THREE.DirectionalLight(0xffffff, 1.2);
light.position.set(15, 30, 20);
scene.add(light);
scene.add(new THREE.AmbientLight(0x666666));

const world = new CANNON.World();
world.gravity.set(0, -9.81, 0);

let timeScale = 1.0; 

// --- 2. SCHRITT: DER OZEAN ---
const waterGeometry = new THREE.PlaneGeometry(300, 300);
const waterMaterial = new THREE.MeshBasicMaterial({ color: 0x1177ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
const waterVisual = new THREE.Mesh(waterGeometry, waterMaterial);
waterVisual.rotation.x = Math.PI / 2;
scene.add(waterVisual);

// --- 3. SCHRITT: DER RAMM-FELSEN ---
const rockGeo = new THREE.BoxGeometry(4, 8, 4);
const rockMat = new THREE.MeshLambertMaterial({ color: 0x555555 });
const rockVisual = new THREE.Mesh(rockGeo, rockMat);
rockVisual.position.set(0, 2, -15);
scene.add(rockVisual);

const rockShape = new CANNON.Box(new CANNON.Vec3(2, 4, 2));
const rockBody = new CANNON.Body({ mass: 0, shape: rockShape, position: new CANNON.Vec3(0, 2, -15) });
world.addBody(rockBody);

// --- 4. SCHRITT: SCHIFFS-DESIGN ---
const schiffsDesign = [
    { x: 0, y: 0, z: -1, typ: "Maschinenraum", material: "Stahl", leben: 100, brennt: false },
    { x: 0, y: 0, z: 0,  typ: "Frachtraum",   material: "Stahl", leben: 100, brennt: false },
    { x: 0, y: 0, z: 1,  typ: "Schlafraum",   material: "Holz",  leben: 60,  brennt: false },
    { x: 0, y: 1, z: -1, typ: "Brücke",       material: "Stahl", leben: 100, brennt: false },
    { x: 0, y: 1, z: 0,  typ: "Zimmer",       material: "Holz",  leben: 60,  brennt: false },
    { x: 0, y: 1, z: 1,  typ: "Zimmer",       material: "Holz",  leben: 60,  brennt: false },
    { x: 0, y: 2, z: 1,  typ: "Mast",         material: "Holz",  leben: 40,  brennt: false },
    { x: 0, y: 3, z: 1,  typ: "Segel",        material: "Holz",  leben: 30,  brennt: false }
];

let counts = { Frachtraum: 0, Schlafraum: 0, Mast: 0 };
schiffsDesign.forEach(b => { if(counts[b.typ] !== undefined) counts[b.typ]++; });
let schiffstyp = counts.Mast > 0 ? "Piratenschiff" : "Passagierschiff";
document.getElementById("ship-type").innerText = schiffstyp;

// --- 5. COMPUND-BODY BAUEN ---
const shipBody = new CANNON.Body({ mass: 0, position: new CANNON.Vec3(0, 1.5, 0) });
const shipVisualGroup = new THREE.Group();

const blockGeo = new THREE.BoxGeometry(1, 1, 1);
const matFarben = {
    "Stahl": new THREE.MeshLambertMaterial({ color: 0x708090 }),
    "Holz": new THREE.MeshLambertMaterial({ color: 0x8B4513 }),
    "Feuer": new THREE.MeshBasicMaterial({ color: 0xff3300 })
};

let gesamtMasse = 0;

schiffsDesign.forEach(b => {
    const mesh = new THREE.Mesh(blockGeo, b.material === "Stahl" ? matFarben.Stahl : matFarben.Holz);
    mesh.position.set(b.x, b.y, b.z);
    shipVisualGroup.add(mesh);
    b.mesh = mesh;

    const shape = new CANNON.Box(new CANNON.Vec3(0.5, 0.5, 0.5));
    const offset = new CANNON.Vec3(b.x, b.y, b.z);
    shipBody.addShape(shape, offset);

    gesamtMasse += (b.material === "Stahl") ? 3 : 1;
});

shipBody.mass = gesamtMasse;
shipBody.updateMassProperties();
world.addBody(shipBody);
scene.add(shipVisualGroup);

// --- 6. KOLLISIONSERKENNUNG ---
let schiffZerstört = false;
shipBody.addEventListener("collide", function(e) {
    if(e.body === rockBody && !schiffZerstört) {
        schiffZerstört = true;
        document.getElementById("ship-type").innerHTML = `<span style='color:red;'>KOLLISION! Schiff SINKT!</span>`;
        shipBody.mass += 50; 
        shipBody.updateMassProperties();
    }
});

// --- 7. TASTEN-ABFRAGE ---
const keys = { w: false, a: false, s: false, d: false };
window.addEventListener('keydown', (e) => { 
    if(e.key.toLowerCase() in keys) keys[e.key.toLowerCase()] = true;
    if(e.key === ' ') timeScale = 0.15;
    if(e.key.toLowerCase() === 'f') entzuendeFeuer();
});
window.addEventListener('keyup', (e) => { 
    if(e.key.toLowerCase() in keys) keys[e.key.toLowerCase()] = false;
    if(e.key === ' ') timeScale = 1.0;
});

function entzuendeFeuer() {
    const holz = schiffsDesign.filter(b => b.material === "Holz" && !b.brennt);
    if(holz.length > 0) {
        const ziel = holz[Math.floor(Math.random() * holz.length)];
        ziel.brennt = true;
        ziel.mesh.material = matFarben.Feuer;
    }
}

// --- 8. GAME LOOP ---
const clock = new THREE.Clock();
let feuerIntervall = 0;

function animate() {
    requestAnimationFrame(animate);

    let dt = clock.getDelta() * timeScale;
    if (dt > 0.1) dt = 0.1;

    world.step(dt);

    // FEUER-LOGIK
    feuerIntervall += dt;
    if (feuerIntervall > 1.2) {
        feuerIntervall = 0;
        schiffsDesign.forEach(b => {
            if (b.brennt) {
                b.leben -= 20;
                schiffsDesign.forEach(n => {
                    if (!n.brennt && n.material === "Holz") {
                        let dist = Math.abs(b.x-n.x) + Math.abs(b.y-n.y) + Math.abs(b.z-n.z);
                        if (dist === 1 && Math.random() > 0.3) {
                            n.brennt = true;
                            n.mesh.material = matFarben.Feuer;
                        }
                    }
                });
            }
        });

        for (let i = schiffsDesign.length - 1; i >= 0; i--) {
            let b = schiffsDesign[i];
            if (b.brennt && b.leben <= 0) {
                shipVisualGroup.remove(b.mesh);
                if(b.y === 0) {
                    shipBody.mass += 15;
                    shipBody.updateMassProperties();
                }
                schiffsDesign.splice(i, 1);
            }
        }
    }

    // AUFTRIEB
    if (shipBody.position.y < 0.5) {
        const tiefe = Math.abs(shipBody.position.y - 0.5);
        const auftrieb = new CANNON.Vec3(0, (9.81 * shipBody.mass) + (tiefe * 60), 0);
        shipBody.applyForce(auftrieb, shipBody.position);
        shipBody.linearDamping = 0.4;
        shipBody.angularDamping = 0.4;

        if(shipBody.mass > gesamtMasse) {
            shipBody.applyForce(new CANNON.Vec3(8, -4, 0), new CANNON.Vec3(0.5, 0, 0));
        }
    }

    // ANTRIEB
    const dir = new CANNON.Vec3(0, 0, -1);
    shipBody.quaternion.vmult(dir, dir);

    if (keys.w) shipBody.applyForce(dir.scale(45), shipBody.position);
    if (keys.s) shipBody.applyForce(dir.scale(-30), shipBody.position);
    if (keys.a) shipBody.angularVelocity.y = 1.4;
    if (keys.d) shipBody.angularVelocity.y = -1.4;

    shipVisualGroup.position.copy(shipBody.position);
    shipVisualGroup.quaternion.copy(shipBody.quaternion);

    camera.position.set(shipBody.position.x, shipBody.position.y + 6, shipBody.position.z + 12);
    camera.lookAt(shipBody.position);

    renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
