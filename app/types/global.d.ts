// Global type augmentations for the events app.

declare global {
  interface Window {
    // Reserved for future client-side hooks / tracking.
    __eventsDataLayer?: unknown[];
  }
}

export {};
