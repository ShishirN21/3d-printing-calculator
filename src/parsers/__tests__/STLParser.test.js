import STLParser from '../STLParser.js';

describe('STLParser', () => {
  let parser;

  beforeEach(() => {
    parser = new STLParser();
  });

  describe('canParse', () => {
    it('should accept STL files', () => {
      const file = new File([''], 'test.stl', { type: 'application/octet-stream' });
      expect(parser.canParse(file)).toBe(true);
    });

    it('should accept STL files with uppercase extension', () => {
      const file = new File([''], 'test.STL', { type: 'application/octet-stream' });
      expect(parser.canParse(file)).toBe(true);
    });

    it('should reject non-STL files', () => {
      const file = new File([''], 'test.gcode', { type: 'text/plain' });
      expect(parser.canParse(file)).toBe(false);
    });

    it('should reject files without extensions', () => {
      const file = new File([''], 'test', { type: 'application/octet-stream' });
      expect(parser.canParse(file)).toBe(false);
    });
  });

  describe('validateSTLFile', () => {
    it('should reject files that are too small', () => {
      const smallBuffer = new ArrayBuffer(50); // Less than 80 bytes
      const result = parser.validateSTLFile(smallBuffer);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('File too small to be a valid STL file');
    });

    it('should identify ASCII STL format', () => {
      const asciiSTL = `solid test
facet normal 0 0 1
  outer loop
    vertex 0 0 0
    vertex 1 0 0
    vertex 0 1 0
  endloop
endfacet
endsolid test`;
      
      const buffer = parser.encodeText(asciiSTL);
      const result = parser.validateSTLFile(buffer.buffer);
      
      expect(result.format).toBe('ascii');
      expect(result.isValid).toBe(true);
    });

    it('should identify binary STL format', () => {
      // Create a minimal binary STL with 1 triangle
      const buffer = new ArrayBuffer(134); // 80 + 4 + 50
      const view = new DataView(buffer);
      
      // Header (80 bytes) - fill with zeros
      // Triangle count (4 bytes)
      view.setUint32(80, 1, true); // 1 triangle, little endian
      
      // Triangle data (50 bytes)
      // Normal vector (12 bytes)
      view.setFloat32(84, 0, true);
      view.setFloat32(88, 0, true);
      view.setFloat32(92, 1, true);
      
      // Vertex 1 (12 bytes)
      view.setFloat32(96, 0, true);
      view.setFloat32(100, 0, true);
      view.setFloat32(104, 0, true);
      
      // Vertex 2 (12 bytes)
      view.setFloat32(108, 1, true);
      view.setFloat32(112, 0, true);
      view.setFloat32(116, 0, true);
      
      // Vertex 3 (12 bytes)
      view.setFloat32(120, 0, true);
      view.setFloat32(124, 1, true);
      view.setFloat32(128, 0, true);
      
      // Attribute byte count (2 bytes)
      view.setUint16(132, 0, true);
      
      const result = parser.validateSTLFile(buffer);
      
      expect(result.format).toBe('binary');
      expect(result.isValid).toBe(true);
    });

    it('should reject binary STL with incorrect file size', () => {
      const buffer = new ArrayBuffer(100); // Too small for claimed triangle count
      const view = new DataView(buffer);
      
      // Set triangle count to 2 (would need 184 bytes total)
      view.setUint32(80, 2, true);
      
      const result = parser.validateSTLFile(buffer);
      
      expect(result.isValid).toBe(false);
      expect(result.errors[0]).toContain('file size mismatch');
    });

    it('should reject ASCII STL without proper start', () => {
      const invalidSTL = `invalid start
facet normal 0 0 1
  outer loop
    vertex 0 0 0
    vertex 1 0 0
    vertex 0 1 0
  endloop
endfacet
endsolid test`;
      
      const buffer = parser.encodeText(invalidSTL);
      const result = parser.validateSTLFile(buffer.buffer);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('ASCII STL file must start with "solid"');
    });

    it('should reject ASCII STL without proper end', () => {
      const invalidSTL = `solid test
facet normal 0 0 1
  outer loop
    vertex 0 0 0
    vertex 1 0 0
    vertex 0 1 0
  endloop
endfacet
invalid end`;
      
      const buffer = parser.encodeText(invalidSTL);
      const result = parser.validateSTLFile(buffer.buffer);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('ASCII STL file must end with "endsolid"');
    });
  });

  describe('calculateVolume', () => {
    it('should calculate volume for a simple ASCII STL triangle', () => {
      // Simple triangle forming a tetrahedron with origin
      const asciiSTL = `solid test
facet normal 0 0 1
  outer loop
    vertex 1 0 0
    vertex 0 1 0
    vertex 0 0 1
  endloop
endfacet
endsolid test`;
      
      const buffer = parser.encodeText(asciiSTL);
      const volume = parser.calculateVolume(buffer.buffer);
      
      expect(volume).toBeGreaterThan(0);
      expect(volume).toBeCloseTo(1/6, 5); // Volume of tetrahedron with vertices at (0,0,0), (1,0,0), (0,1,0), (0,0,1)
    });

    it('should calculate volume for a unit cube (ASCII STL)', () => {
      // Unit cube made of 12 triangles (2 per face, 6 faces)
      const unitCubeSTL = `solid cube
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 1 0 0
    vertex 1 1 0
  endloop
endfacet
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 1 1 0
    vertex 0 1 0
  endloop
endfacet
facet normal 0 0 1
  outer loop
    vertex 0 0 1
    vertex 1 1 1
    vertex 1 0 1
  endloop
endfacet
facet normal 0 0 1
  outer loop
    vertex 0 0 1
    vertex 0 1 1
    vertex 1 1 1
  endloop
endfacet
facet normal 0 -1 0
  outer loop
    vertex 0 0 0
    vertex 1 0 1
    vertex 1 0 0
  endloop
endfacet
facet normal 0 -1 0
  outer loop
    vertex 0 0 0
    vertex 0 0 1
    vertex 1 0 1
  endloop
endfacet
facet normal 0 1 0
  outer loop
    vertex 0 1 0
    vertex 1 1 1
    vertex 0 1 1
  endloop
endfacet
facet normal 0 1 0
  outer loop
    vertex 0 1 0
    vertex 1 1 0
    vertex 1 1 1
  endloop
endfacet
facet normal -1 0 0
  outer loop
    vertex 0 0 0
    vertex 0 1 1
    vertex 0 0 1
  endloop
endfacet
facet normal -1 0 0
  outer loop
    vertex 0 0 0
    vertex 0 1 0
    vertex 0 1 1
  endloop
endfacet
facet normal 1 0 0
  outer loop
    vertex 1 0 0
    vertex 1 0 1
    vertex 1 1 1
  endloop
endfacet
facet normal 1 0 0
  outer loop
    vertex 1 0 0
    vertex 1 1 1
    vertex 1 1 0
  endloop
endfacet
endsolid cube`;
      
      const buffer = parser.encodeText(unitCubeSTL);
      const volume = parser.calculateVolume(buffer.buffer);
      
      expect(volume).toBeCloseTo(1.0, 3); // Unit cube should have volume 1
    });

    it('should calculate volume for a rectangular prism (known geometry)', () => {
      // 2x3x4 rectangular prism, expected volume = 24
      const prismSTL = `solid prism
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 2 0 0
    vertex 2 3 0
  endloop
endfacet
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 2 3 0
    vertex 0 3 0
  endloop
endfacet
facet normal 0 0 1
  outer loop
    vertex 0 0 4
    vertex 2 3 4
    vertex 2 0 4
  endloop
endfacet
facet normal 0 0 1
  outer loop
    vertex 0 0 4
    vertex 0 3 4
    vertex 2 3 4
  endloop
endfacet
facet normal 0 -1 0
  outer loop
    vertex 0 0 0
    vertex 2 0 4
    vertex 2 0 0
  endloop
endfacet
facet normal 0 -1 0
  outer loop
    vertex 0 0 0
    vertex 0 0 4
    vertex 2 0 4
  endloop
endfacet
facet normal 0 1 0
  outer loop
    vertex 0 3 0
    vertex 2 3 4
    vertex 0 3 4
  endloop
endfacet
facet normal 0 1 0
  outer loop
    vertex 0 3 0
    vertex 2 3 0
    vertex 2 3 4
  endloop
endfacet
facet normal -1 0 0
  outer loop
    vertex 0 0 0
    vertex 0 3 4
    vertex 0 0 4
  endloop
endfacet
facet normal -1 0 0
  outer loop
    vertex 0 0 0
    vertex 0 3 0
    vertex 0 3 4
  endloop
endfacet
facet normal 1 0 0
  outer loop
    vertex 2 0 0
    vertex 2 0 4
    vertex 2 3 4
  endloop
endfacet
facet normal 1 0 0
  outer loop
    vertex 2 0 0
    vertex 2 3 4
    vertex 2 3 0
  endloop
endfacet
endsolid prism`;
      
      const buffer = parser.encodeText(prismSTL);
      const volume = parser.calculateVolume(buffer.buffer);
      
      expect(volume).toBeCloseTo(24.0, 2); // 2x3x4 = 24
    });

    it('should calculate volume for binary STL', () => {
      // Create a binary STL with one triangle
      const buffer = new ArrayBuffer(134); // 80 + 4 + 50
      const view = new DataView(buffer);
      
      // Triangle count
      view.setUint32(80, 1, true);
      
      // Normal vector
      view.setFloat32(84, 0, true);
      view.setFloat32(88, 0, true);
      view.setFloat32(92, 1, true);
      
      // Triangle vertices forming tetrahedron with origin
      // Vertex 1: (1, 0, 0)
      view.setFloat32(96, 1, true);
      view.setFloat32(100, 0, true);
      view.setFloat32(104, 0, true);
      
      // Vertex 2: (0, 1, 0)
      view.setFloat32(108, 0, true);
      view.setFloat32(112, 1, true);
      view.setFloat32(116, 0, true);
      
      // Vertex 3: (0, 0, 1)
      view.setFloat32(120, 0, true);
      view.setFloat32(124, 0, true);
      view.setFloat32(128, 1, true);
      
      const volume = parser.calculateVolume(buffer);
      
      expect(volume).toBeGreaterThan(0);
      expect(volume).toBeCloseTo(1/6, 5);
    });

    it('should calculate volume for binary STL unit cube', () => {
      // Create a binary STL with 12 triangles forming a unit cube
      const triangleCount = 12;
      const buffer = new ArrayBuffer(80 + 4 + (triangleCount * 50));
      const view = new DataView(buffer);
      
      // Set triangle count
      view.setUint32(80, triangleCount, true);
      
      // Define cube faces as triangles
      const cubeTriangles = [
        // Bottom face (z=0)
        [[0,0,0], [1,0,0], [1,1,0]], [[0,0,0], [1,1,0], [0,1,0]],
        // Top face (z=1)
        [[0,0,1], [1,1,1], [1,0,1]], [[0,0,1], [0,1,1], [1,1,1]],
        // Front face (y=0)
        [[0,0,0], [1,0,1], [1,0,0]], [[0,0,0], [0,0,1], [1,0,1]],
        // Back face (y=1)
        [[0,1,0], [1,1,1], [0,1,1]], [[0,1,0], [1,1,0], [1,1,1]],
        // Left face (x=0)
        [[0,0,0], [0,1,1], [0,0,1]], [[0,0,0], [0,1,0], [0,1,1]],
        // Right face (x=1)
        [[1,0,0], [1,0,1], [1,1,1]], [[1,0,0], [1,1,1], [1,1,0]]
      ];
      
      for (let i = 0; i < triangleCount; i++) {
        const offset = 84 + (i * 50);
        const triangle = cubeTriangles[i];
        
        // Normal vector (simplified, not calculated)
        view.setFloat32(offset, 0, true);
        view.setFloat32(offset + 4, 0, true);
        view.setFloat32(offset + 8, 1, true);
        
        // Vertices
        for (let j = 0; j < 3; j++) {
          const vertexOffset = offset + 12 + (j * 12);
          view.setFloat32(vertexOffset, triangle[j][0], true);
          view.setFloat32(vertexOffset + 4, triangle[j][1], true);
          view.setFloat32(vertexOffset + 8, triangle[j][2], true);
        }
        
        // Attribute byte count
        view.setUint16(offset + 48, 0, true);
      }
      
      const volume = parser.calculateVolume(buffer);
      
      expect(volume).toBeCloseTo(1.0, 2); // Unit cube volume should be 1
    });

    it('should calculate volume for binary STL sphere approximation', () => {
      // Create a simple 8-triangle approximation of a sphere (octahedron)
      // Radius 1, expected volume ≈ 1.33 (√2/3 ≈ 0.471 for octahedron, but we'll use a rough approximation)
      const triangleCount = 8;
      const buffer = new ArrayBuffer(80 + 4 + (triangleCount * 50));
      const view = new DataView(buffer);
      
      view.setUint32(80, triangleCount, true);
      
      // Octahedron vertices: (±1,0,0), (0,±1,0), (0,0,±1)
      const octahedronTriangles = [
        [[1,0,0], [0,1,0], [0,0,1]],   // +x, +y, +z
        [[1,0,0], [0,0,1], [0,-1,0]],  // +x, +z, -y
        [[1,0,0], [0,-1,0], [0,0,-1]], // +x, -y, -z
        [[1,0,0], [0,0,-1], [0,1,0]],  // +x, -z, +y
        [[-1,0,0], [0,1,0], [0,0,-1]], // -x, +y, -z
        [[-1,0,0], [0,0,-1], [0,-1,0]], // -x, -z, -y
        [[-1,0,0], [0,-1,0], [0,0,1]], // -x, -y, +z
        [[-1,0,0], [0,0,1], [0,1,0]]   // -x, +z, +y
      ];
      
      for (let i = 0; i < triangleCount; i++) {
        const offset = 84 + (i * 50);
        const triangle = octahedronTriangles[i];
        
        // Normal vector (simplified)
        view.setFloat32(offset, 0, true);
        view.setFloat32(offset + 4, 0, true);
        view.setFloat32(offset + 8, 1, true);
        
        // Vertices
        for (let j = 0; j < 3; j++) {
          const vertexOffset = offset + 12 + (j * 12);
          view.setFloat32(vertexOffset, triangle[j][0], true);
          view.setFloat32(vertexOffset + 4, triangle[j][1], true);
          view.setFloat32(vertexOffset + 8, triangle[j][2], true);
        }
        
        // Attribute byte count
        view.setUint16(offset + 48, 0, true);
      }
      
      const volume = parser.calculateVolume(buffer);
      
      expect(volume).toBeGreaterThan(0);
      expect(volume).toBeCloseTo(1.33, 1); // Rough approximation for octahedron
    });

    it('should handle multiple triangles in ASCII STL', () => {
      // Two triangles forming a larger volume
      const asciiSTL = `solid test
facet normal 0 0 1
  outer loop
    vertex 1 0 0
    vertex 0 1 0
    vertex 0 0 1
  endloop
endfacet
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 0 1 0
    vertex 1 0 0
  endloop
endfacet
endsolid test`;
      
      const buffer = parser.encodeText(asciiSTL);
      const volume = parser.calculateVolume(buffer.buffer);
      
      expect(volume).toBeGreaterThan(0);
      // Volume should be sum of both tetrahedra - the actual calculation gives 1/6
      expect(volume).toBeCloseTo(1/6, 5);
    });

    it('should return null for invalid STL data', () => {
      const invalidBuffer = new ArrayBuffer(100);
      // Fill with random data that doesn't form valid STL
      const view = new Uint8Array(invalidBuffer);
      for (let i = 0; i < view.length; i++) {
        view[i] = Math.floor(Math.random() * 256);
      }
      
      const volume = parser.calculateVolume(invalidBuffer);
      expect(volume).toBeNull();
    });
  });

  describe('estimateMaterialUsage', () => {
    it('should estimate material usage from volume with defaults', () => {
      const result = {
        data: {
          filamentUsage: null,
          materialType: null,
          slicerInfo: { settings: {} }
        },
        warnings: []
      };
      
      const volume = 1000; // 1000 mm³ = 1 cm³
      parser.estimateMaterialUsage(volume, result);
      
      expect(result.data.filamentUsage).toBeDefined();
      expect(result.data.filamentUsage.unit).toBe('grams');
      expect(result.data.filamentUsage.value).toBeGreaterThan(0);
      
      // With 20% infill and 1.24 g/cm³ density: 1 cm³ * 0.2 * 1.24 = 0.248g
      expect(result.data.filamentUsage.value).toBeCloseTo(0.25, 1);
      
      expect(result.data.slicerInfo.settings.modelVolume).toBe(1);
      expect(result.data.slicerInfo.settings.infillPercentage).toBe(20);
      expect(result.data.slicerInfo.settings.materialDensity).toBe(1.24);
      
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings[0]).toContain('20% infill');
    });

    it('should handle custom infill percentage', () => {
      const result = {
        data: {
          filamentUsage: null,
          materialType: null,
          slicerInfo: { settings: {} }
        },
        warnings: []
      };
      
      const volume = 1000; // 1 cm³
      parser.estimateMaterialUsage(volume, result, { infillPercentage: 50 });
      
      // With 50% infill: 1 cm³ * 0.5 * 1.24 = 0.62g
      expect(result.data.filamentUsage.value).toBeCloseTo(0.62, 2);
      expect(result.data.slicerInfo.settings.infillPercentage).toBe(50);
      expect(result.warnings[0]).toContain('50% infill');
    });

    it('should handle different material types', () => {
      const result = {
        data: {
          filamentUsage: null,
          materialType: null,
          slicerInfo: { settings: {} }
        },
        warnings: []
      };
      
      const volume = 1000; // 1 cm³
      parser.estimateMaterialUsage(volume, result, { materialType: 'abs175' });
      
      // With ABS density (1.04 g/cm³): 1 cm³ * 0.2 * 1.04 = 0.208g
      expect(result.data.filamentUsage.value).toBeCloseTo(0.21, 1);
      expect(result.data.materialType).toBe('abs175');
      expect(result.data.slicerInfo.settings.materialType).toBe('abs175');
      expect(result.data.slicerInfo.settings.materialDensity).toBe(1.04);
      expect(result.warnings[0]).toContain('ABS');
    });

    it('should handle custom density', () => {
      const result = {
        data: {
          filamentUsage: null,
          materialType: null,
          slicerInfo: { settings: {} }
        },
        warnings: []
      };
      
      const volume = 1000; // 1 cm³
      parser.estimateMaterialUsage(volume, result, { customDensity: 2.0 });
      
      // With custom density: 1 cm³ * 0.2 * 2.0 = 0.4g
      expect(result.data.filamentUsage.value).toBeCloseTo(0.4, 2);
      expect(result.data.slicerInfo.settings.materialDensity).toBe(2.0);
    });

    it('should handle large volumes correctly', () => {
      const result = {
        data: {
          filamentUsage: null,
          materialType: null,
          slicerInfo: { settings: {} }
        },
        warnings: []
      };
      
      const volume = 100000; // 100 cm³
      parser.estimateMaterialUsage(volume, result);
      
      expect(result.data.filamentUsage.value).toBeCloseTo(24.8, 1); // 100 * 0.2 * 1.24
      expect(result.data.slicerInfo.settings.modelVolume).toBe(100);
    });
  });

  describe('calculateInfillVariations', () => {
    it('should calculate material usage for different infill percentages', () => {
      const volume = 1000; // 1 cm³
      const variations = parser.calculateInfillVariations(volume, 'pla175');
      
      expect(variations).toHaveLength(7); // 10, 15, 20, 25, 50, 75, 100
      
      // Check first variation (10% infill)
      expect(variations[0].infillPercentage).toBe(10);
      expect(variations[0].weight).toBeCloseTo(0.12, 2); // 1 * 0.1 * 1.24
      expect(variations[0].description).toContain('Draft');
      
      // Check last variation (100% infill)
      expect(variations[6].infillPercentage).toBe(100);
      expect(variations[6].weight).toBeCloseTo(1.24, 2); // 1 * 1.0 * 1.24
      expect(variations[6].description).toContain('Solid');
    });

    it('should work with different material types', () => {
      const volume = 1000; // 1 cm³
      const variations = parser.calculateInfillVariations(volume, 'abs175');
      
      // Check 20% infill with ABS density
      const variation20 = variations.find(v => v.infillPercentage === 20);
      expect(variation20.weight).toBeCloseTo(0.21, 2); // 1 * 0.2 * 1.04
    });
  });

  describe('getMaterialDisplayName', () => {
    it('should return display names for known materials', () => {
      expect(parser.getMaterialDisplayName('pla175')).toBe('PLA (1.75mm)');
      expect(parser.getMaterialDisplayName('abs175')).toBe('ABS (1.75mm)');
      expect(parser.getMaterialDisplayName('petg175')).toBe('PETG (1.75mm)');
    });

    it('should return the key for unknown materials', () => {
      expect(parser.getMaterialDisplayName('unknown')).toBe('unknown');
    });
  });

  describe('getInfillDescription', () => {
    it('should return appropriate descriptions for infill percentages', () => {
      expect(parser.getInfillDescription(10)).toContain('Draft');
      expect(parser.getInfillDescription(20)).toContain('Standard');
      expect(parser.getInfillDescription(50)).toContain('strong');
      expect(parser.getInfillDescription(100)).toContain('Solid');
    });
  });

  describe('crossProduct', () => {
    it('should calculate cross product correctly', () => {
      const a = { x: 1, y: 0, z: 0 };
      const b = { x: 0, y: 1, z: 0 };
      const result = parser.crossProduct(a, b);
      
      expect(result.x).toBe(0);
      expect(result.y).toBe(0);
      expect(result.z).toBe(1);
    });

    it('should handle zero vectors', () => {
      const a = { x: 0, y: 0, z: 0 };
      const b = { x: 1, y: 1, z: 1 };
      const result = parser.crossProduct(a, b);
      
      expect(result.x).toBe(0);
      expect(result.y).toBe(0);
      expect(result.z).toBe(0);
    });
  });

  describe('dotProduct', () => {
    it('should calculate dot product correctly', () => {
      const a = { x: 1, y: 2, z: 3 };
      const b = { x: 4, y: 5, z: 6 };
      const result = parser.dotProduct(a, b);
      
      expect(result).toBe(32); // 1*4 + 2*5 + 3*6 = 4 + 10 + 18 = 32
    });

    it('should handle zero vectors', () => {
      const a = { x: 0, y: 0, z: 0 };
      const b = { x: 1, y: 2, z: 3 };
      const result = parser.dotProduct(a, b);
      
      expect(result).toBe(0);
    });
  });

  describe('parse', () => {
    it('should successfully parse a valid ASCII STL file', async () => {
      const asciiSTL = `solid test
facet normal 0 0 1
  outer loop
    vertex 1 0 0
    vertex 0 1 0
    vertex 0 0 1
  endloop
endfacet
endsolid test`;
      
      const buffer = parser.encodeText(asciiSTL);
      const blob = new Blob([buffer], { type: 'application/octet-stream' });
      const file = new File([blob], 'test.stl');
      
      const result = await parser.parse(file);
      
      expect(result.success).toBe(true);
      expect(result.data.volume).toBeGreaterThan(0);
      expect(result.data.filamentUsage).toBeDefined();
      expect(result.data.filamentUsage.unit).toBe('grams');
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle parsing errors gracefully', async () => {
      const invalidData = 'not an STL file';
      const blob = new Blob([invalidData], { type: 'application/octet-stream' });
      const file = new File([blob], 'test.stl');
      
      const result = await parser.parse(file);
      
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.confidence).toBe(0);
    });

    it('should calculate confidence score correctly', () => {
      const data = {
        volume: 100,
        filamentUsage: { value: 5, unit: 'grams' },
        slicerInfo: { settings: { modelVolume: 100, infillPercentage: 20 } }
      };
      
      const confidence = parser.calculateConfidence(data);
      
      expect(confidence).toBeGreaterThan(0.8); // Should be high confidence
      expect(confidence).toBeLessThanOrEqual(1);
    });

    it('should have low confidence for missing data', () => {
      const data = {
        volume: null,
        filamentUsage: null,
        slicerInfo: { settings: {} }
      };
      
      const confidence = parser.calculateConfidence(data);
      
      expect(confidence).toBe(0);
    });
  });

  describe('integration with material densities', () => {
    it('should use correct default density', () => {
      expect(parser.defaultDensity).toBe(1.24); // PLA density
      expect(parser.materialDensities.pla175).toBe(1.24);
    });

    it('should have reasonable density values', () => {
      expect(parser.materialDensities.petg175).toBeGreaterThan(1);
      expect(parser.materialDensities.abs175).toBeGreaterThan(1);
      expect(parser.materialDensities.metal175).toBeGreaterThan(2);
    });
  });
});