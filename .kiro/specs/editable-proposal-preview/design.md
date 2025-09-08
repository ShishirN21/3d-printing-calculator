# Design Document

## Overview

This design transforms the existing proposal preview from a read-only display into an interactive, editable interface. The solution uses inline editing components that maintain the professional appearance while allowing real-time content modification. The edited content will be stored in component state and used for PDF generation instead of the original calculated values.

## Architecture

The editable proposal preview will extend the existing proposal preview block with:

1. **Editable Field Components**: Custom React components that switch between display and edit modes
2. **State Management**: Additional state to track edited proposal content separate from calculation inputs
3. **PDF Integration**: Modified PDF generation to use edited content when available
4. **Reset Functionality**: Ability to restore original values from calculation inputs

### Component Structure
```
App.js
├── ProposalPreviewBlock (enhanced)
│   ├── EditableField (new component)
│   ├── EditableTextArea (new component)
│   └── ResetControls (new component)
└── PDF Generation (modified to use edited content)
```

## Components and Interfaces

### EditableField Component
```javascript
const EditableField = ({ 
  value, 
  originalValue, 
  onSave, 
  type = 'text', 
  placeholder = '', 
  className = '',
  multiline = false 
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);
  const [hasChanges, setHasChanges] = useState(false);
  
  // Component logic for inline editing
};
```

### Proposal Content State
```javascript
const [editedProposalContent, setEditedProposalContent] = useState({
  projectName: '',
  customerName: '',
  customerEmail: '',
  serviceDescription: '',
  materialDescription: '',
  additionalNotes: '',
  // ... other editable fields
});
```

### State Management Strategy
- **Original Values**: Derived from calculation inputs and results
- **Edited Values**: Stored in separate state object
- **Display Logic**: Show edited value if exists, otherwise show original
- **Reset Logic**: Clear edited values to restore originals

## Data Models

### Editable Content Structure
```javascript
const editableFields = {
  // Header Information
  projectName: {
    original: inputs.projectName,
    edited: editedProposalContent.projectName,
    type: 'text',
    label: 'Project Name'
  },
  customerName: {
    original: inputs.customerName,
    edited: editedProposalContent.customerName,
    type: 'text',
    label: 'Customer Name'
  },
  customerEmail: {
    original: inputs.customerEmail,
    edited: editedProposalContent.customerEmail,
    type: 'email',
    label: 'Customer Email'
  },
  
  // Service Details
  serviceDescription: {
    original: `${inputs.printQuantity > 1 ? `${inputs.printQuantity} copies of 3D printed part` : '3D printed part'}`,
    edited: editedProposalContent.serviceDescription,
    type: 'text',
    label: 'Service Description'
  },
  materialDescription: {
    original: `${results.units.feetUsed.toFixed(1)} ft of filament`,
    edited: editedProposalContent.materialDescription,
    type: 'text',
    label: 'Material Description'
  },
  
  // Notes
  additionalNotes: {
    original: inputs.notes,
    edited: editedProposalContent.additionalNotes,
    type: 'textarea',
    label: 'Additional Notes'
  }
};
```

## Error Handling

### Input Validation
- **Email Fields**: Validate email format before saving
- **Numeric Fields**: Ensure proper number formatting for costs
- **Required Fields**: Prevent empty values for critical fields
- **Length Limits**: Enforce reasonable character limits for text fields

### State Consistency
- **Calculation Updates**: When inputs change, preserve edited content that doesn't conflict
- **Reset Conflicts**: Handle cases where original values change after editing
- **PDF Generation**: Gracefully handle missing or invalid edited content

## Testing Strategy

### Unit Testing
- Test EditableField component in various states (view, edit, modified)
- Test state management for edited content
- Test reset functionality for individual and bulk operations
- Test PDF generation with edited vs original content

### Integration Testing
- Test complete edit workflow from preview to PDF
- Test interaction between calculation updates and edited content
- Test visual indicators and user feedback
- Test accessibility of editable interface

### User Experience Testing
- Verify intuitive editing experience
- Test visual feedback for modified fields
- Confirm professional appearance is maintained
- Test keyboard navigation and accessibility

## Implementation Considerations

### Performance
- Minimize re-renders when switching between edit modes
- Debounce input changes to avoid excessive state updates
- Lazy load editing components only when needed

### User Experience
- **Visual Feedback**: Clear indicators for editable fields and modifications
- **Keyboard Support**: Tab navigation and Enter/Escape for edit mode
- **Mobile Friendly**: Touch-friendly edit controls for mobile devices
- **Undo/Redo**: Consider implementing undo functionality for complex edits

### Accessibility
- **Screen Readers**: Proper ARIA labels for editable fields
- **Keyboard Navigation**: Full keyboard accessibility for editing
- **Focus Management**: Proper focus handling when entering/exiting edit mode
- **Color Contrast**: Ensure edited field indicators meet accessibility standards

### Data Persistence
- **Session Storage**: Consider persisting edited content across page refreshes
- **Local Storage**: Option to save frequently used customizations
- **Export/Import**: Potential future feature to save/load proposal templates

## Visual Design

### Edit Mode Indicators
```css
.editable-field {
  position: relative;
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.2s ease;
}

.editable-field:hover {
  background-color: #f8f9fa;
  border: 1px dashed #007bff;
}

.editable-field.editing {
  background-color: white;
  border: 2px solid #007bff;
  box-shadow: 0 0 0 0.2rem rgba(0, 123, 255, 0.25);
}

.editable-field.modified {
  background-color: #fff3cd;
  border-left: 4px solid #ffc107;
}
```

### Reset Controls
- Individual field reset buttons (small 'x' or reset icon)
- Global reset button for all modifications
- Confirmation dialog for bulk reset operations
- Visual indication of which fields have been modified

## Security Considerations

### Input Sanitization
- Sanitize all user input before displaying or including in PDF
- Prevent XSS attacks through malicious input
- Validate email addresses and other formatted fields

### Content Validation
- Ensure edited content doesn't break PDF generation
- Validate that required fields maintain appropriate content
- Prevent injection of malicious HTML or scripts