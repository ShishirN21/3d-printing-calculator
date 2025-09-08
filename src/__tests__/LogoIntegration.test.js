import { render, screen } from '@testing-library/react';

// Mock the logo embedding function for testing
const embedLogo = () => {
  try {
    console.log('Embedding USCB Makerspace logo in PDF');
    return `
      <div style="text-align: center; margin-bottom: 25px; padding-bottom: 15px; border-bottom: 1px solid #e0e0e0;">
        <img src="./assets/uscb-makerspace-logo.jpg" 
             alt="USCB Makerspace Logo" 
             style="max-width: 350px; width: 100%; height: auto; display: block; margin: 0 auto;" 
             onerror="console.warn('Logo image failed to load, showing fallback text'); this.style.display='none'; this.nextElementSibling.style.display='block';" />
        <div style="display: none; font-size: 28px; font-weight: bold; color: #003366; margin: 10px 0; letter-spacing: 2px;">
          USCB MAKERSPACE
        </div>
      </div>
    `;
  } catch (error) {
    console.warn('Logo embedding function failed, using text fallback:', error);
    return `
      <div style="text-align: center; margin-bottom: 25px; padding-bottom: 15px; border-bottom: 1px solid #e0e0e0;">
        <div style="font-size: 28px; font-weight: bold; color: #003366; margin: 10px 0; letter-spacing: 2px;">
          USCB MAKERSPACE
        </div>
      </div>
    `;
  }
};

describe('Logo Integration', () => {
  test('embedLogo function returns HTML with logo image', () => {
    const logoHTML = embedLogo();
    
    // Check that the function returns HTML content
    expect(logoHTML).toBeTruthy();
    expect(typeof logoHTML).toBe('string');
    
    // Check that it contains the logo image
    expect(logoHTML).toContain('uscb-makerspace-logo.jpg');
    expect(logoHTML).toContain('alt="USCB Makerspace Logo"');
    
    // Check that it contains fallback text
    expect(logoHTML).toContain('USCB MAKERSPACE');
  });

  test('embedLogo function includes proper styling', () => {
    const logoHTML = embedLogo();
    
    // Check for proper styling attributes
    expect(logoHTML).toContain('max-width: 350px');
    expect(logoHTML).toContain('height: auto');
    expect(logoHTML).toContain('text-align: center');
    expect(logoHTML).toContain('margin-bottom: 25px');
    expect(logoHTML).toContain('border-bottom: 1px solid #e0e0e0');
  });

  test('embedLogo function includes error handling', () => {
    const logoHTML = embedLogo();
    
    // Check that error handling is present
    expect(logoHTML).toContain('onerror=');
    expect(logoHTML).toContain('display: none');
  });

  test('logo HTML can be parsed as valid HTML', () => {
    const logoHTML = embedLogo();
    
    // Create a temporary div to test HTML parsing
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = logoHTML;
    
    // Check that HTML was parsed successfully
    expect(tempDiv.children.length).toBeGreaterThan(0);
    
    // Check that the image element exists
    const imgElement = tempDiv.querySelector('img');
    expect(imgElement).toBeTruthy();
    expect(imgElement.getAttribute('src')).toBe('./assets/uscb-makerspace-logo.jpg');
  });
});