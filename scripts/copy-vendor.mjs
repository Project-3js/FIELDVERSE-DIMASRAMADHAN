// Menyalin build Three.js dari node_modules ke src/vendor agar game bisa jalan offline
// tanpa bundler. Jalankan: npm run vendor (setelah npm install).
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('src/vendor', { recursive: true });
copyFileSync('node_modules/three/build/three.module.min.js', 'src/vendor/three.module.min.js');
copyFileSync('node_modules/three/LICENSE', 'src/vendor/THREE_LICENSE.txt');
console.log('Three.js disalin ke src/vendor/');
