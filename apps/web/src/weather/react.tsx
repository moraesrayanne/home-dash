import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  createDeviceWeather,
  INITIAL_WEATHER,
  type DeviceWeather,
  type DeviceWeatherStore,
} from './device-weather.js';

const WeatherContext = createContext<DeviceWeatherStore | null>(null);

/** Keeps the weather while the user changes tabs. Goes inside the session gate. */
export function WeatherProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createDeviceWeather);
  return <WeatherContext.Provider value={store}>{children}</WeatherContext.Provider>;
}

const INERT: DeviceWeatherStore = {
  getState: () => INITIAL_WEATHER,
  subscribe: () => () => {},
  start: () => {},
  stop: () => {},
  retry: () => {},
};

/**
 * Weather of the place where this device is. It is only followed while a screen that shows it is
 * open: a page like the photo upload never asks for the location. For one screen at a time.
 * Without a `<WeatherProvider>` (isolated screens in tests) it stays loading.
 */
export function useDeviceWeather(): DeviceWeather & { retry: () => void } {
  const store = useContext(WeatherContext) ?? INERT;
  const state = useSyncExternalStore(store.subscribe, store.getState);
  useEffect(() => {
    store.start();
    return () => store.stop();
  }, [store]);
  return { ...state, retry: store.retry };
}

/** Whether there is weather to show, without following it. */
export function useHasWeather(): boolean {
  const store = useContext(WeatherContext) ?? INERT;
  return useSyncExternalStore(store.subscribe, () => store.getState().answer?.data != null);
}
