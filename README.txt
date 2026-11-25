NOIR Try-On Stage 2
Replace try-on.html in your project root. Add src/pages/try-on-modal.css and src/js/try-on-modal.js.
Choose one of six body-part buttons to open the modal. Crop by dragging crop edges/corners. Freehand lasso uses a black stroke. Convert to PNG applies lasso transparency and removes near-white background. Processing stays in browser.

Three.js dependencies now reference local src/js/vendor/three files. They could not be bundled here because network access to jsDelivr was unavailable. For fully offline use, obtain Three.js v0.160.0 and place three.module.js, OrbitControls.js, GLTFLoader.js, DecalGeometry.js into src/js/vendor/three.
