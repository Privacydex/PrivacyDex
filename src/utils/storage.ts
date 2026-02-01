/**
 * Browser localStorage adapter that mimics the node-localstorage interface
 * This allows us to use the same API as node-localstorage but with browser localStorage
 */
export interface StorageInterface {
  setItem(key: string, value: string): void;
  getItem(key: string): string | null;
  removeItem(key: string): void;
  clear(): void;
  key(index: number): string | null;
  readonly length: number;
}

export class BrowserStorage implements StorageInterface {
  private prefix: string;

  constructor(prefix: string = 'privacy-cash-') {
    this.prefix = prefix;
  }

  setItem(key: string, value: string): void {
    try {
      localStorage.setItem(this.prefix + key, value);
    } catch (error) {
      console.error('Error setting localStorage item:', error);
    }
  }

  getItem(key: string): string | null {
    try {
      return localStorage.getItem(this.prefix + key);
    } catch (error) {
      console.error('Error getting localStorage item:', error);
      return null;
    }
  }

  removeItem(key: string): void {
    try {
      localStorage.removeItem(this.prefix + key);
    } catch (error) {
      console.error('Error removing localStorage item:', error);
    }
  }

  clear(): void {
    try {
      // Clear only items with our prefix
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(this.prefix)) {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      console.error('Error clearing localStorage:', error);
    }
  }

  key(index: number): string | null {
    try {
      const keys = Object.keys(localStorage).filter(key => key.startsWith(this.prefix));
      return keys[index] || null;
    } catch (error) {
      console.error('Error getting localStorage key:', error);
      return null;
    }
  }

  get length(): number {
    try {
      return Object.keys(localStorage).filter(key => key.startsWith(this.prefix)).length;
    } catch (error) {
      console.error('Error getting localStorage length:', error);
      return 0;
    }
  }
}

// Create a default instance
export const browserStorage = new BrowserStorage();