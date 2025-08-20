// Core calculation functions for 3D printing cost estimation

export function hhmmToHours(hhmm) {
  if (!hhmm) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) + (m || 0) / 60;
}

export function gramsToFeet(grams, diameterMm, density) {
  const d_cm = diameterMm / 10;
  const area_cm2 = Math.PI * (d_cm / 2) * (d_cm / 2);
  const volume_cm3 = grams / density;
  const length_cm = volume_cm3 / area_cm2;
  return length_cm / 30.48;
}

export function estimate(inputs) {
  const rate = inputs.customerType === 'internal' ? 10 : 20;
  
  const pricePerFoot = inputs.pricePerFootOverride ?? 
    ((inputs.spoolPrice || 0) / Math.max(1, inputs.spoolLengthFt || 1));
  
  let feetUsed = 0;
  if (inputs.usedMeters != null) {
    feetUsed = inputs.usedMeters * 3.28084;
  } else if (inputs.usedInches != null) {
    feetUsed = inputs.usedInches / 12;
  } else if (inputs.usedGrams != null) {
    const d = inputs.diameterMm || 1.75;
    const dens = inputs.density_g_cm3 || 1.24;
    feetUsed = gramsToFeet(inputs.usedGrams, d, dens);
  }
  
  const hours = hhmmToHours(inputs.timeHHMM);
  
  const filamentBase = feetUsed * pricePerFoot;
  const filamentCharge = (filamentBase + 1.0) * 1.15; // +$1 then +15%
  const labor = rate * hours;
  
  const total = filamentCharge + labor;
  
  return {
    units: { feetUsed, hours },
    lineItems: {
      pricePerFoot,
      filamentBase,
      plusOne: 1.0,
      filamentAfterPlusOne: filamentBase + 1.0,
      filamentMarkup15pct: (filamentBase + 1.0) * 0.15,
      filamentCharge,
      laborRate: rate,
      labor
    },
    total
  };
}