import { DEFAULT_SETTINGS } from '@hd/shared';
import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../notices/index.js';
import { expectNoA11yViolations } from '../../../test/axe.js';
import type { ConnectionStatus, MessagesByType } from '../../../ws/index.js';
import { climaSample, weatherSample, type WeatherSampleName } from '../../weather-samples.js';
import type { CardState } from '../types.js';
import { ClimaCard } from './ClimaCard.js';
import type { DeviceLocation } from './ClimaLocationPrompt.js';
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

const show = (state: CardState<ClimaData>, location?: DeviceLocation) =>
  render(
    <ToastProvider>
      <ClimaCard {...state} location={location} />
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
  it('shows the name of the place, or "Sua localização"', () => {
    const { unmount } = ready('sol', { city: 'Cidade Exemplo' });
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Cidade Exemplo');
    unmount();
    ready('sol', { city: null });
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Sua localização');
  });

  /** Clicks the credit; true when the browser would follow the link. */
  const follows = (pointerType: string) => {
    const link = screen.getByRole('link', { name: 'Dados: Open-Meteo.com' });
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
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', 'https://open-meteo.com/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(follows('mouse')).toBe(true);
    expect(follows('')).toBe(true); // keyboard
  });

  it.each(['touch', 'pen'])('%s never leaves the panel: a notice shows the credit', (pointer) => {
    ready('sol');
    expect(follows(pointer)).toBe(false);
    expect(screen.getByText(/CC BY 4\.0/)).toBeInTheDocument();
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

  const ask = (status: DeviceLocation['status'], turnOn = vi.fn()) => {
    const view = show({ status: 'empty' }, { status, turnOn });
    return { ...view, turnOn };
  };
  const button = () => within(card()).getByRole('button', { name: /^Usar a localização/ });

  it('no location: asks where, and the button turns it on', async () => {
    const { container, turnOn } = ask('off');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Clima');
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      'De onde você quer ver o clima?',
    );
    expect(
      screen.getByText('O clima acompanha este aparelho, inclusive em viagem.'),
    ).toBeInTheDocument();
    expect(button()).toHaveTextContent('Usar a localização deste aparelho');
    fireEvent.click(button());
    expect(turnOn).toHaveBeenCalledOnce();
    await expectNoA11yViolations(container);
  });

  it('no location: has no button that would do nothing', () => {
    show({ status: 'empty' });
    expect(within(card()).queryByRole('button')).not.toBeInTheDocument();
  });

  it('requesting: the button waits and says it', async () => {
    const { container } = ask('requesting');
    expect(button()).toBeDisabled();
    expect(button()).toHaveTextContent('obtendo a localização');
    await expectNoA11yViolations(container);
  });

  it.each([
    ['denied', /está bloqueada/],
    ['unavailable', /Não foi possível obter/],
    ['on', /Aguardando o clima/],
  ] as const)('%s: explains and lets try again', async (status, text) => {
    const { container } = ask(status);
    expect(within(card()).getByRole('status')).toHaveTextContent(text);
    expect(button()).toBeEnabled();
    await expectNoA11yViolations(container);
  });
});

describe('resolveClimaState', () => {
  const data = weatherSample('sol', NOW);
  const of = (payload: unknown, connection: ConnectionStatus = 'online') =>
    resolveClimaState(
      { 'weather.updated': { type: 'weather.updated', payload, ts: 1 } },
      connection,
    );
  const failed = (cause: string) => ({ status: 'error', fetchedAt: null, data: null, cause });

  it('nothing received: loading, and error once the connection is given up', () => {
    expect(resolveClimaState({}, 'online')).toEqual({ status: 'loading' });
    expect(resolveClimaState({}, 'offline')).toEqual({ status: 'error' });
  });

  it('ok and stale show the data, also without a connection', () => {
    const ok = { status: 'ok', fetchedAt: 1, data };
    const expected = { weather: data, stale: false, city: null };
    expect(of(ok)).toEqual({ status: 'ready', data: expected });
    expect(of(ok, 'offline')).toEqual({ status: 'ready', data: expected });
    expect(of({ ...ok, status: 'stale', cause: 'timeout' })).toEqual({
      status: 'ready',
      data: { ...expected, stale: true },
    });
  });

  it('without data, the cause decides', () => {
    expect(of(failed('timeout'))).toEqual({ status: 'error' });
    expect(of(failed('not_configured'))).toEqual({ status: 'empty' });
    expect(of(failed('source_changed'))).toEqual({ status: 'loading' });
    expect(of(failed('source_changed'), 'offline')).toEqual({ status: 'error' });
  });

  it('a payload outside the contract is a failure of this card, not a crash', () => {
    expect(of({ some: 'data' })).toEqual({ status: 'error' });
    expect(of({ status: 'ok', fetchedAt: 1, data: { current: {} } })).toEqual({ status: 'error' });
  });

  it('takes the name of the place from the newest settings', () => {
    const settings = (city: string) => ({
      ...DEFAULT_SETTINGS,
      weather: { city, latitude: 0, longitude: 0 },
    });
    const messages: MessagesByType = {
      snapshot: {
        type: 'snapshot',
        payload: { weather: { status: 'ok', fetchedAt: 1, data }, settings: settings('Antes') },
        ts: 1,
      },
    };
    expect(resolveClimaState(messages, 'online').data?.city).toBe('Antes');
    const renamed: MessagesByType = {
      ...messages,
      'settings.updated': { type: 'settings.updated', payload: settings('Depois'), ts: 2 },
    };
    expect(resolveClimaState(renamed, 'online').data?.city).toBe('Depois');
  });
});
