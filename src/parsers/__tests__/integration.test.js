import GCodeParser from '../GCodeParser.js';
import STLParser from '../STLParser.js';
import BGCodeParser from '../BGCodeParser.js';

describe('Parser Integration', () => {
  test('should be able to import all parsers', () => {
    expect(GCodeParser).toBeDefined();
    expect(STLParser).toBeDefined();
    expect(BGCodeParser).toBeDefined();
  });

  test('should create parser instances', () => {
    const gCodeParser = new GCodeParser();
    const stlParser = new STLParser();
    const bgCodeParser = new BGCodeParser();

    expect(gCodeParser).toBeInstanceOf(GCodeParser);
    expect(stlParser).toBeInstanceOf(STLParser);
    expect(bgCodeParser).toBeInstanceOf(BGCodeParser);
  });

  test('should have consistent interface across parsers', () => {
    const parsers = [
      new GCodeParser(),
      new STLParser(),
      new BGCodeParser()
    ];

    parsers.forEach(parser => {
      expect(typeof parser.canParse).toBe('function');
      expect(typeof parser.parse).toBe('function');
      expect(Array.isArray(parser.supportedExtensions)).toBe(true);
    });
  });

  test('should handle different file types correctly', () => {
    const gCodeParser = new GCodeParser();
    const stlParser = new STLParser();
    const bgCodeParser = new BGCodeParser();

    // Test file type recognition
    expect(gCodeParser.canParse({ name: 'test.gcode' })).toBe(true);
    expect(gCodeParser.canParse({ name: 'test.bgcode' })).toBe(false);

    expect(stlParser.canParse({ name: 'test.stl' })).toBe(true);
    expect(stlParser.canParse({ name: 'test.gcode' })).toBe(false);

    expect(bgCodeParser.canParse({ name: 'test.bgcode' })).toBe(true);
    expect(bgCodeParser.canParse({ name: 'test.3mf' })).toBe(true);
    expect(bgCodeParser.canParse({ name: 'test.gcode' })).toBe(false);
  });

  test('should have unique supported extensions', () => {
    const gCodeParser = new GCodeParser();
    const stlParser = new STLParser();
    const bgCodeParser = new BGCodeParser();

    const allExtensions = [
      ...gCodeParser.supportedExtensions,
      ...stlParser.supportedExtensions,
      ...bgCodeParser.supportedExtensions
    ];

    // Check that each parser handles different file types
    expect(gCodeParser.supportedExtensions).toContain('.gcode');
    expect(stlParser.supportedExtensions).toContain('.stl');
    expect(bgCodeParser.supportedExtensions).toContain('.bgcode');

    // Verify no overlap in primary extensions
    expect(gCodeParser.supportedExtensions).not.toContain('.stl');
    expect(gCodeParser.supportedExtensions).not.toContain('.bgcode');
    expect(stlParser.supportedExtensions).not.toContain('.gcode');
    expect(stlParser.supportedExtensions).not.toContain('.bgcode');
  });
});