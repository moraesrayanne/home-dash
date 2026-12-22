import type { WeatherResponse } from '@hd/shared';
import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../notices/index.js';
import { expectNoA11yViolations } from '../../../test/axe.js';
import type { DeviceWeather, LocationStatus } from '../../../weather/index.js';
import type { ConnectionStatus } from '../../../ws/index.js';
import { climaSample, weatherSample, type WeatherSampleName } from '../../weather-samples.js';
import type { CardState } from '../types.js';
import { ClimaCard } from './ClimaCard.js';
import { resolveClimaState, type ClimaData } from './clima-state.js';
import { rainChance, readingTime, upcomingHours } from './forecast.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
// Local time on purpose: the card follows the zone of the device, whatever it is.
const NOW = new Date(2026, 11, 14, 9, 20).getTime();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (state: CardState<ClimaData>, location?: LocationStatus, onRetry?: () => void) =>
  render(
    <ToastProvider>
      <ClimaCard {...state} location={location} onRetry={onRetry} />
    </ToastProvider>,
  );
const ready = (name: WeatherSampleName, options?: Parameters<typeof climaSample>[2]) =>
  show({ status: 'ready', data: climaSample(name, NOW, options) });
const card = () => screen.getByRole('region', { name: 'Clima' });
const hours = () =>
  within(card())
    .getAllByRole('listitem')
    .map((item) => [...item.querySelectorAll('span')].map((span) => span.textContent));

describe('each condition', () => {
  it.each<[WeatherSampleName, string, string, string, string]>([
    ['sol', 'clear', '24°', 'Ensolarado', 'Umidade 62%'],
    ['parcial', 'partly_cloudy', '22°', 'Parcialmente nublado', 'Umidade 70%'],
    ['nublado', 'cloudy', '19°', 'Nublado', 'Umidade 78%'],
    ['chuva', 'rain', '18°', 'Chuva', 'Chuva 80%Umidade 88%'],
    ['tempestade', 'storm', '20°', 'Tempestade', 'Chuva 95%Umidade 92%'],
    ['neblina', 'fog', '16°', 'Neblina', 'Umidade 95%'],
    ['calor', 'heat', '36°', 'Calor intenso', 'Umidade 28%'],
    ['noite', 'night', '19°', 'Noite limpa', 'Umidade 68%'],
    ['noite-com-chuva', 'night_rain', '17°', 'Chuva à noite', 'Chuva 70%Umidade 90%'],
    ['neve', 'snow', '-2°', 'Neve', 'Umidade 86%'],
  ])('%s', async (name, look, temperature, label, extra) => {
    const { container } = ready(name);
    expect(card()).toHaveAttribute('data-look', look);
    expect(card().style.getPropertyValue('--weather-bg')).toBe(`var(--weather-bg-${look})`);
    expect(within(card()).getByText(temperature, { selector: 'p' })).toBeInTheDocument();
    expect(within(card()).getByText(label, { selector: 'p' })).toBeInTheDocument();
    expect(within(card()).getByText(/^Umidade/).parentElement).toHaveTextContent(extra);
    expect(within(card()).queryByText(/Atualizado/)).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('shows the maximum and the minimum of the day', () => {
    ready('sol');
    expect(within(card()).getByText('Máx')).toHaveTextContent('Máx 28°');
    expect(within(card()).getByText('Mín')).toHaveTextContent('Mín 18°');
  });

  it('a partly cloudy night has the moon but is not called clear', () => {
    const data = climaSample('noite', NOW);
    data.weather.current.condition = 'partly_cloudy';
    show({ status: 'ready', data });
    expect(card()).toHaveAttribute('data-look', 'night');
    expect(within(card()).getByText('Parcialmente nublado', { selector: 'p' })).toBeInTheDocument();
  });
});

describe('six hours', () => {
  it('starts at the current one, in the zone of the device, with the condition as text', () => {
    ready('sol');
    expect(hours()).toEqual([
      ['Agora', 'Ensolarado', '24°'],
      ['10h', 'Ensolarado', '25°'],
      ['11h', 'Ensolarado', '26°'],
      ['12h', 'Parcialmente nublado', '27°'],
      ['13h', 'Parcialmente nublado', '28°'],
      ['14h', 'Nublado', '27°'],
    ]);
  });

  it('writes the hours after midnight with two digits', () => {
    const late = new Date(2026, 11, 14, 22, 40).getTime();
    const labels = upcomingHours(weatherSample('noite', late), false, late).map((h) => h.label);
    expect(labels).toEqual(['Agora', '23h', '00h', '01h', '02h', '03h']);
  });

  it('drops the hours already over', () => {
    const reading = weatherSample('sol', NOW);
    const labels = upcomingHours(reading, true, NOW + 2 * HOUR).map((h) => h.label);
    expect(labels).toEqual(['Agora', '12h', '13h', '14h', '15h', '16h']);
  });

  it('"Agora" repeats the reading, unless it is old: then it is the forecast of this hour', () => {
    const reading = weatherSample('sol', NOW);
    reading.current.temperatureC = 21;
    expect(upcomingHours(reading, false, NOW)[0]?.temperatureC).toBe(21);
    expect(upcomingHours(reading, true, NOW)[0]?.temperatureC).toBe(24);
  });

  it('says so when no hour is left', () => {
    ready('sol', { stale: true, ageMs: 26 * HOUR });
    expect(within(card()).queryByRole('list')).not.toBeInTheDocument();
    expect(within(card()).getByText('Sem previsão para as próximas horas.')).toBeInTheDocument();
  });
});

it('the chance of rain is of the hour in progress, and absent when unknown', () => {
  const reading = weatherSample('chuva', NOW);
  reading.hourly[0]!.precipitationChance = 10; // the hour that ended at 09:00
  reading.hourly[1]!.precipitationChance = 55; // from 09:00 to 10:00
  expect(rainChance(reading, NOW)).toBe(55);
  reading.hourly[1]!.precipitationChance = null;
  expect(rainChance(reading, NOW)).toBeNull();
});

describe('last value', () => {
  it('stale: keeps the data and tells when it is from', async () => {
    const { container } = ready('chuva', { stale: true, ageMs: 30 * MINUTE });
    expect(within(card()).getByText('18°', { selector: 'p' })).toBeInTheDocument();
    expect(within(card()).getByText('Atualizado às 08:50')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('tells it too when the server is gone and never marked the value as stale', () => {
    ready('sol', { ageMs: 2 * HOUR });
    expect(within(card()).getByText('Atualizado às 07:20')).toBeInTheDocument();
  });

  it('adds the day when it is not today', () => {
    expect(readingTime(new Date(NOW - 24 * HOUR).toISOString(), NOW)).toBe(
      'Atualizado em 13/12, 09:20',
    );
  });
});

describe('place and credit', () => {
  const heading = () => screen.getByRole('heading', { level: 2 });
  const OSM = 'Nome da cidade: OpenStreetMap';

  it('shows the city and credits both sources', async () => {
    const { container } = ready('sol');
    expect(heading()).toHaveTextContent(/^Clima: Belo Horizonte$/);
    expect(within(card()).getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('link', { name: OSM })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/copyright',
    );
    await expectNoA11yViolations(container);
  });

  it('without a city says that it is where the device is, and credits only the weather', () => {
    ready('sol', { placeName: null });
    expect(heading()).toHaveTextContent(/^Clima: Sua localização$/);
    expect(within(card()).getAllByRole('link')).toHaveLength(1);
  });

  it('cuts a long name on the screen only: the text is whole', () => {
    const placeName = 'Vila Bela da Santíssima Trindade';
    ready('sol', { placeName });
    expect(within(heading()).getByText(placeName)).toHaveClass('truncate');
    expect(within(card()).getByText('24°', { selector: 'p' })).toBeInTheDocument();
  });

  it('simulated: says so and credits nobody', async () => {
    const { container } = ready('sol', { simulated: true });
    expect(within(card()).getByText('Dados simulados')).toBeInTheDocument();
    expect(within(card()).queryByRole('link')).not.toBeInTheDocument();
    expect(card()).not.toHaveTextContent('Open-Meteo');
    await expectNoA11yViolations(container);
  });

  /** Clicks the credit; true when the browser would follow the link. */
  const follows = (pointerType: string, name = 'Dados: Open-Meteo.com') => {
    const link = screen.getByRole('link', { name });
    const click = createEvent.click(link);
    Object.defineProperty(click, 'pointerType', { value: pointerType });
    // jsdom has no navigation: stop it after the card had its say.
    let followed = false;
    window.addEventListener(
      'click',
      (event) => {
        followed = !event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    fireEvent(link, click);
    return followed;
  };

  it('is a link to Open-Meteo in another tab', () => {
    ready('sol');
    const link = screen.getByRole('link', { name: 'Dados: Open-Meteo.com' });
    expect(link).toHaveAttribute('href', 'https://open-meteo.com/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(follows('mouse')).toBe(true);
    expect(follows('')).toBe(true); // keyboard
  });

  it.each(['touch', 'pen'])('%s never leaves the panel: a notice shows the credit', (pointer) => {
    ready('sol');
    expect(follows(pointer)).toBe(false);
    expect(screen.getByText(/CC BY 4\.0/)).toBeInTheDocument();
    expect(follows(pointer, OSM)).toBe(false);
    expect(screen.getByText(/openstreetmap\.org\/copyright/)).toBeInTheDocument();
  });

  it('never leaves the panel on a device whose main pointer is the finger', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(pointer: coarse)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    ready('sol');
    expect(follows('')).toBe(false);
  });
});

describe('without weather', () => {
  it('loading: skeleton and "Carregando", visible with reduced motion', async () => {
    const { container } = show({ status: 'loading' });
    expect(card()).toHaveAttribute('aria-busy', 'true');
    const loading = within(card()).getByRole('status');
    expect(loading).toHaveTextContent('Carregando');
    expect(loading).toHaveClass('sr-only', 'motion-reduce:not-sr-only');
    await expectNoA11yViolations(container);
  });

  it('error: discreet notice, with a retry only when there is one', async () => {
    const { container } = show({ status: 'error' });
    expect(within(card()).getByRole('status')).toHaveTextContent('Clima indisponível');
    expect(within(card()).queryByRole('button')).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  const ask = (location: LocationStatus, onRetry = vi.fn()) => {
    const view = show({ status: 'empty' }, location, onRetry);
    return { ...view, onRetry };
  };
  const button = () => within(card()).getByRole('button', { name: /^Usar a localização/ });

  it.each([
    ['denied', /está bloqueada/],
    ['unavailable', /Não foi possível obter/],
  ] as const)('%s: explains, and the button tries again', async (location, text) => {
    const { container, onRetry } = ask(location);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Clima');
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      'De onde você quer ver o clima?',
    );
    expect(within(card()).getByRole('status')).toHaveTextContent(text);
    fireEvent.click(button());
    expect(onRetry).toHaveBeenCalledOnce();
    await expectNoA11yViolations(container);
  });

  it('asking: explains what is missing, without a button', async () => {
    const { container } = ask('asking');
    expect(within(card()).getByRole('status')).toHaveTextContent(/escolha permitir/);
    expect(within(card()).queryByRole('button')).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('requesting: the button waits and says it', async () => {
    const { container } = ask('requesting');
    expect(button()).toBeDisabled();
    expect(button()).toHaveTextContent('obtendo a localização');
    await expectNoA11yViolations(container);
  });
});

describe('resolveClimaState', () => {
  const weather = weatherSample('sol', NOW);
  const answer: WeatherResponse = {
    status: 'ok',
    fetchedAt: 1,
    data: weather,
    simulated: false,
    refreshInMs: 1,
  };
  const of = (device: Partial<DeviceWeather>, connection: ConnectionStatus = 'online') =>
    resolveClimaState({ location: 'on', answer: null, failed: false, ...device }, connection);

  it('loading until there is an answer, and error once the connection is given up', () => {
    expect(of({ location: 'locating' })).toEqual({ status: 'loading' });
    expect(of({})).toEqual({ status: 'loading' });
    expect(of({}, 'offline')).toEqual({ status: 'error' });
  });

  it('shows the data, also without a connection or after a failed request', () => {
    const expected = { status: 'ready', data: { weather, stale: false, simulated: false } };
    expect(of({ answer })).toEqual(expected);
    expect(of({ answer }, 'offline')).toEqual(expected);
    expect(of({ answer, failed: true })).toEqual(expected);
  });

  it('passes on the name of the city', () => {
    const { data } = of({ answer: { ...answer, placeName: 'Cidade' } });
    expect(data?.placeName).toBe('Cidade');
  });

  it('passes on that the value is old, or invented', () => {
    expect(of({ answer: { ...answer, status: 'stale' } }).data?.stale).toBe(true);
    expect(of({ answer: { ...answer, simulated: true } }).data?.simulated).toBe(true);
  });

  it('is an error when neither our server nor the provider has an answer', () => {
    expect(of({ failed: true })).toEqual({ status: 'error' });
    expect(of({ answer: { ...answer, status: 'error', data: null } })).toEqual({ status: 'error' });
  });

  it.each(['asking', 'requesting', 'denied', 'unavailable'] as const)('%s: empty', (location) => {
    expect(of({ location }, 'offline')).toEqual({ status: 'empty' });
  });
});
