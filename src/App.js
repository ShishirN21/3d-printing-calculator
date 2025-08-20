import React, { useState, useMemo } from 'react';
import { estimate } from './calculator';
import html2pdf from 'html2pdf.js';
import './App.css';

const materials = [
  { id: 'pla175', name: 'PLA 1.75mm', density: 1.24, diameter: 1.75 },
  { id: 'petg175', name: 'PETG 1.75mm', density: 1.27, diameter: 1.75 },
  { id: 'abs175', name: 'ABS 1.75mm', density: 1.04, diameter: 1.75 },
];

function App() {
  const [inputs, setInputs] = useState({
    customerType: 'internal',
    spoolPrice: 25,
    spoolLengthFt: 1100,
    pricePerFootOverride: '',
    usedInches: 5309.34,
    usedMeters: '',
    usedGrams: '',
    timeHHMM: '14:53',
    diameterMm: 1.75,
    density_g_cm3: 1.24,
    projectName: 'Sample Project',
    customerName: 'John Doe',
    customerEmail: 'john@example.com',
    notes: ''
  });

  const [filamentUnit, setFilamentUnit] = useState('inches');
  const [selectedMaterial, setSelectedMaterial] = useState('pla175');

  const results = useMemo(() => {
    try {
      const calcInputs = {
        ...inputs,
        usedMeters: filamentUnit === 'meters' ? parseFloat(inputs.usedMeters) || 0 : null,
        usedInches: filamentUnit === 'inches' ? parseFloat(inputs.usedInches) || 0 : null,
        usedGrams: filamentUnit === 'grams' ? parseFloat(inputs.usedGrams) || 0 : null,
        spoolPrice: parseFloat(inputs.spoolPrice) || 0,
        spoolLengthFt: parseFloat(inputs.spoolLengthFt) || 1,
        pricePerFootOverride: inputs.pricePerFootOverride ? parseFloat(inputs.pricePerFootOverride) : null
      };
      return estimate(calcInputs);
    } catch (error) {
      return null;
    }
  }, [inputs, filamentUnit]);

  const updateInput = (key, value) => {
    setInputs(prev => ({ ...prev, [key]: value }));
  };

  const handleMaterialChange = (materialId) => {
    const material = materials.find(m => m.id === materialId);
    if (material) {
      setSelectedMaterial(materialId);
      updateInput('diameterMm', material.diameter);
      updateInput('density_g_cm3', material.density);
    }
  };

  const generateProposal = () => {
    if (!results) return;

    const isExternal = inputs.customerType === 'external';
    const template = isExternal ? 
      `**Project:** ${inputs.projectName}
**Customer:** ${inputs.customerName} (${inputs.customerEmail})
**Type:** External

## Summary
- 3D printing service
- Filament used: ${results.units.feetUsed.toFixed(1)} ft
- Estimated printer time: ${results.units.hours.toFixed(2)} h

## Price (USD)
- Filament: $${results.lineItems.filamentCharge.toFixed(2)} [(feet × $/ft + $1) × 1.15]
- Labor (@ $${results.lineItems.laborRate}/hr): $${results.lineItems.labor.toFixed(2)}

**Total: $${results.total.toFixed(2)}**

## Assumptions
- Based on PrusaSlicer inputs provided
- Price valid 14 days

**Notes:** ${inputs.notes}` :
      `**Project:** ${inputs.projectName}
**Requester:** ${inputs.customerName} (${inputs.customerEmail})
**Type:** Internal (chargeback)

## Cost Summary
- Filament: $${results.lineItems.filamentCharge.toFixed(2)} [(feet × $/ft + $1) × 1.15]
- Labor (@ $${results.lineItems.laborRate}/hr): $${results.lineItems.labor.toFixed(2)}

**Total: $${results.total.toFixed(2)}**

## Details
- Filament used: ${results.units.feetUsed.toFixed(1)} ft
- Printer time: ${results.units.hours.toFixed(2)} h

**Validity:** 14 days
**Budget Code:** __________

**Notes:** ${inputs.notes}`;

    return template;
  };

  const downloadPDF = () => {
    const proposal = generateProposal();
    const element = document.createElement('div');
    element.innerHTML = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px;">
        ${proposal.split('\n').map(line => {
          if (line.startsWith('**') && line.endsWith('**')) {
            return `<h3>${line.slice(2, -2)}</h3>`;
          } else if (line.startsWith('## ')) {
            return `<h2>${line.slice(3)}</h2>`;
          } else if (line.startsWith('- ')) {
            return `<p style="margin-left: 20px;">${line.slice(2)}</p>`;
          } else {
            return `<p>${line}</p>`;
          }
        }).join('')}
      </div>
    `;

    const opt = {
      margin: 1,
      filename: `3d-printing-quote-${inputs.projectName.replace(/\s+/g, '-').toLowerCase()}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(element).save();
  };

  return (
    <div className="app">
      <h1>3D Printing Cost Calculator</h1>
      
      <div className="main-content">
        <div className="inputs-section">
          <h2>Inputs</h2>
          
          <div className="input-group">
            <label>Customer Type</label>
            <div className="toggle-group">
              <button 
                className={inputs.customerType === 'internal' ? 'active' : ''}
                onClick={() => updateInput('customerType', 'internal')}
              >
                Internal ($10/hr)
              </button>
              <button 
                className={inputs.customerType === 'external' ? 'active' : ''}
                onClick={() => updateInput('customerType', 'external')}
              >
                External ($20/hr)
              </button>
            </div>
          </div>

          <div className="input-group">
            <h3>Filament Pricing</h3>
            <div className="input-row">
              <label>Spool Price ($)</label>
              <input 
                type="number" 
                value={inputs.spoolPrice}
                onChange={(e) => updateInput('spoolPrice', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Spool Length (ft)</label>
              <input 
                type="number" 
                value={inputs.spoolLengthFt}
                onChange={(e) => updateInput('spoolLengthFt', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Override Price/ft (optional)</label>
              <input 
                type="number" 
                step="0.001"
                value={inputs.pricePerFootOverride}
                onChange={(e) => updateInput('pricePerFootOverride', e.target.value)}
                placeholder="Auto-calculated"
              />
            </div>
          </div>

          <div className="input-group">
            <h3>Slicer Info</h3>
            <div className="input-row">
              <label>Filament Used</label>
              <div className="unit-input">
                <input 
                  type="number" 
                  step="0.01"
                  value={
                    filamentUnit === 'meters' ? inputs.usedMeters :
                    filamentUnit === 'inches' ? inputs.usedInches :
                    inputs.usedGrams
                  }
                  onChange={(e) => {
                    const key = filamentUnit === 'meters' ? 'usedMeters' :
                               filamentUnit === 'inches' ? 'usedInches' : 'usedGrams';
                    updateInput(key, e.target.value);
                  }}
                />
                <select value={filamentUnit} onChange={(e) => setFilamentUnit(e.target.value)}>
                  <option value="meters">meters</option>
                  <option value="inches">inches</option>
                  <option value="grams">grams</option>
                </select>
              </div>
            </div>
            
            {filamentUnit === 'grams' && (
              <>
                <div className="input-row">
                  <label>Material</label>
                  <select value={selectedMaterial} onChange={(e) => handleMaterialChange(e.target.value)}>
                    {materials.map(m => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="input-row">
                  <label>Diameter (mm)</label>
                  <input 
                    type="number" 
                    step="0.1"
                    value={inputs.diameterMm}
                    onChange={(e) => updateInput('diameterMm', e.target.value)}
                  />
                </div>
                <div className="input-row">
                  <label>Density (g/cm³)</label>
                  <input 
                    type="number" 
                    step="0.01"
                    value={inputs.density_g_cm3}
                    onChange={(e) => updateInput('density_g_cm3', e.target.value)}
                  />
                </div>
              </>
            )}
            
            <div className="input-row">
              <label>Print Time (h:mm)</label>
              <input 
                type="text" 
                value={inputs.timeHHMM}
                onChange={(e) => updateInput('timeHHMM', e.target.value)}
                placeholder="14:53"
              />
            </div>
          </div>

          <div className="input-group">
            <h3>Project Details</h3>
            <div className="input-row">
              <label>Project Name</label>
              <input 
                type="text" 
                value={inputs.projectName}
                onChange={(e) => updateInput('projectName', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Customer Name</label>
              <input 
                type="text" 
                value={inputs.customerName}
                onChange={(e) => updateInput('customerName', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Customer Email</label>
              <input 
                type="email" 
                value={inputs.customerEmail}
                onChange={(e) => updateInput('customerEmail', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Notes</label>
              <textarea 
                value={inputs.notes}
                onChange={(e) => updateInput('notes', e.target.value)}
                rows="3"
              />
            </div>
          </div>
        </div>

        <div className="results-section">
          <h2>Results</h2>
          
          {results && (
            <>
              <div className="conversions">
                <h3>Conversions</h3>
                <p>Filament feet used: {results.units.feetUsed.toFixed(2)} ft</p>
                <p>Time hours: {results.units.hours.toFixed(2)} h</p>
              </div>

              <div className="line-items">
                <h3>Line Items</h3>
                <p>Price per foot: ${results.lineItems.pricePerFoot.toFixed(4)}</p>
                <p>Filament base: ${results.lineItems.filamentBase.toFixed(2)}</p>
                <p>Plus $1: ${results.lineItems.plusOne.toFixed(2)}</p>
                <p>After +$1: ${results.lineItems.filamentAfterPlusOne.toFixed(2)}</p>
                <p>+15% markup: ${results.lineItems.filamentMarkup15pct.toFixed(2)}</p>
                <p><strong>Filament charge: ${results.lineItems.filamentCharge.toFixed(2)}</strong></p>
                <p><strong>Labor (${results.lineItems.laborRate}/hr): ${results.lineItems.labor.toFixed(2)}</strong></p>
                <p className="total"><strong>Total: ${results.total.toFixed(2)}</strong></p>
              </div>

              <div className="proposal-preview">
                <h3>Proposal Preview</h3>
                <div className="proposal-content">
                  <pre>{generateProposal()}</pre>
                </div>
              </div>

              <div className="actions">
                <button className="generate-btn" onClick={downloadPDF}>
                  Download PDF
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;