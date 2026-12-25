// Security: its cards in the side panel (.guard) in place of Home's. The plan is still as on Home.

export const securityCss = `
  :host(:not(.security)) .guard{display:none!important}
  :host(.security) .rc:not(.guard){display:none!important}
`;
