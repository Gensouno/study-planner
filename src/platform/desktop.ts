// A build-time choice, never inferred from the user agent or a page-supplied global.
export const desktop = import.meta.env.MODE === 'desktop'
