const ACTIVE_SALON_STORAGE_KEY = 'glamora.activeSalon';

export function getStoredActiveSalonId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_SALON_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredActiveSalonId(salonBusinessId: string): boolean {
  try {
    localStorage.setItem(ACTIVE_SALON_STORAGE_KEY, salonBusinessId);
    return true;
  } catch {
    return false;
  }
}
