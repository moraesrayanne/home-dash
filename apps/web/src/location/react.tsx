import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createLocationReporter, type LocationReporter, type LocationStatus } from './reporter.js';

const LocationContext = createContext<LocationReporter | null>(null);

/** Follows the position of this device while mounted. Goes inside the session gate. */
export function LocationProvider({ children }: { children: ReactNode }) {
  const [reporter] = useState(createLocationReporter);
  useEffect(() => {
    reporter.start();
    return () => reporter.stop();
  }, [reporter]);
  return <LocationContext.Provider value={reporter}>{children}</LocationContext.Provider>;
}

type DeviceLocation = {
  status: LocationStatus;
  /** Call it from a tap: the browser may ask for the permission. Also used to try again. */
  turnOn: () => void;
  turnOff: () => void;
};

const INERT: Pick<LocationReporter, 'subscribe' | 'getStatus' | 'turnOn' | 'turnOff'> = {
  subscribe: () => () => {},
  getStatus: () => 'off',
  turnOn: () => {},
  turnOff: () => {},
};

/**
 * Whether this device sends its position for the weather, and how to change it. Without a
 * `<LocationProvider>` (isolated screens in tests) it is always `off` and does nothing.
 */
export function useDeviceLocation(): DeviceLocation {
  const { subscribe, getStatus, turnOn, turnOff } = useContext(LocationContext) ?? INERT;
  const status = useSyncExternalStore(subscribe, getStatus);
  return useMemo(() => ({ status, turnOn, turnOff }), [status, turnOn, turnOff]);
}
