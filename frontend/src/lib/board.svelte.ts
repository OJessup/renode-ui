import type { EventCallback, LedStateChangedArgs } from 'renode-ws-api';
import { SvelteMap } from 'svelte/reactivity';
import { getRenodeWSManager } from './store.svelte';

export interface BoardOpenedArgs {
  machineName: string;
  svg: string;
}

type PartState = Record<string, string>;

interface BoardPartChangedArgs {
  machineName: string;
  name: string;
  state: PartState;
}

interface BuzzerStateChangedArgs {
  machineName: string;
  name: string;
  frequency: number;
}

// Kept here rather than in the panel, so that closing and reopening it loses nothing.
export const board: { opened: BoardOpenedArgs | null; muted: boolean } = $state({
  opened: null,
  muted: false,
});

const leds = new SvelteMap<string, boolean>();
const buzzers = new SvelteMap<string, number>();
const parts = new SvelteMap<string, PartState>();

const key = (machineName: string, name: string) => `${machineName}:${name}`;

export const isLedOn = (name: string) =>
  leds.get(key(board.opened?.machineName ?? '', name)) ?? false;

export const buzzerFrequency = (name: string) =>
  buzzers.get(key(board.opened?.machineName ?? '', name)) ?? 0;

export const partState = (name: string) =>
  parts.get(key(board.opened?.machineName ?? '', name)) ?? {};

export const registerBoardCallbacks = (onOpened: () => void) => {
  const ws = getRenodeWSManager();

  ws.registerEventCallback('board-opened', ((e: BoardOpenedArgs) => {
    board.opened = e;
    onOpened();
  }) as EventCallback);
  ws.registerEventCallback('board-part-changed', ((e: BoardPartChangedArgs) => {
    parts.set(key(e.machineName, e.name), e.state);
  }) as EventCallback);
  ws.registerEventCallback('buzzer-state-changed', ((e: BuzzerStateChangedArgs) => {
    buzzers.set(key(e.machineName, e.name), e.frequency);
  }) as EventCallback);
  ws.registerLedStateChangedCallback((e: LedStateChangedArgs) => {
    leds.set(key(e.machineName, e.name), e.value);
  });
};

export const clearBoard = () => {
  board.opened = null;
  leds.clear();
  buzzers.clear();
  parts.clear();
};
