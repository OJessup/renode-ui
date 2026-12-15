import type { EventCallback } from 'renode-ws-api';
import { getRenodeWSManager } from './store.svelte';

export interface FlightSample {
  launched: boolean;
  phase: string;
  time: number;
  height: number;
  speed: number;
  airbrakes: number;
}

export interface FlightEvent {
  time: number;
  text: string;
  height: number;
}

// Kept here rather than in the panel, so that closing and reopening it loses nothing.
class Flight {
  now = $state.raw<FlightSample | null>(null);
  samples = $state.raw<FlightSample[]>([]);
  events = $state.raw<FlightEvent[]>([]);
}

export const flight = new Flight();

const restart = () => {
  flight.samples = [];
  flight.events = [];
};

export const registerFlightCallbacks = (onOpened: () => void) => {
  const ws = getRenodeWSManager();

  ws.registerEventCallback('flight-sample', ((e: FlightSample) => {
    const opened = flight.now === null;
    // Back on the pad, or launched again since the last sample.
    if (!e.launched || e.time < (flight.now?.time ?? 0)) restart();
    flight.now = e;
    // Once landed it only lies still.
    if (e.launched && e.phase !== 'landed') {
      flight.samples = [...flight.samples, e];
    }
    // Only once, so that the panel can be closed.
    if (opened) onOpened();
  }) as EventCallback);
  ws.registerEventCallback('flight-event', ((e: FlightEvent) => {
    flight.events = [...flight.events, e];
  }) as EventCallback);
};

export const clearFlight = () => {
  flight.now = null;
  restart();
};
