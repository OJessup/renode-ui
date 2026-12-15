<script lang="ts">
  import { onMount } from 'svelte';
  import { Volume2, VolumeX } from '@lucide/svelte';
  import { board, buzzerFrequency, isLedOn, partState } from '$lib/board.svelte';
  import { decrementLoadingTerminalsAmount } from '$lib/store.svelte';

  const VOLUME = 0.04;
  const FADE_S = 0.003; // avoids clicks

  let drawing = $state<HTMLDivElement>();
  let audio = $state.raw<{ context: AudioContext; tone: OscillatorNode; gain: GainNode }>();
  let blocked = $state(false);
  let frequency = $state(0);

  // The drawing names the peripherals it shows, see board-opened.
  $effect(() => {
    if (!board.opened || !drawing) return;

    for (const led of drawing.querySelectorAll<SVGElement>('[data-led]')) {
      led.classList.toggle('on', isLedOn(led.dataset.led!));
    }

    for (const part of drawing.querySelectorAll<SVGElement>('[data-part]')) {
      for (const [name, value] of Object.entries(partState(part.dataset.part!))) {
        part.dataset[name] = value;
        part.style.setProperty(`--${name}`, value);
        for (const text of part.querySelectorAll(`[data-text="${name}"]`)) {
          text.textContent = value;
        }
      }
    }

    let sounding = 0;
    for (const buzzer of drawing.querySelectorAll<SVGElement>('[data-buzzer]')) {
      const hz = buzzerFrequency(buzzer.dataset.buzzer!);
      buzzer.classList.toggle('on', hz > 0);
      sounding ||= hz;
    }
    frequency = sounding;
  });

  $effect(() => {
    if (!audio) return;
    const { context, tone, gain } = audio;
    if (frequency > 0) tone.frequency.setValueAtTime(frequency, context.currentTime);
    gain.gain.setTargetAtTime(
      frequency > 0 && !board.muted ? VOLUME : 0,
      context.currentTime,
      FADE_S,
    );
  });

  onMount(() => {
    decrementLoadingTerminalsAmount();

    const context = new AudioContext();
    const tone = new OscillatorNode(context, { type: 'square' });
    const gain = new GainNode(context, { gain: 0 });
    tone.connect(gain).connect(context.destination);
    tone.start();
    audio = { context, tone, gain };

    // Web views only allow sound once the user has clicked or typed something.
    const onStateChange = () => (blocked = context.state !== 'running');
    const unblock = () => {
      if (context.state !== 'running') context.resume();
    };
    onStateChange();
    context.addEventListener('statechange', onStateChange);
    window.addEventListener('pointerdown', unblock, true);
    window.addEventListener('keydown', unblock, true);

    return () => {
      window.removeEventListener('pointerdown', unblock, true);
      window.removeEventListener('keydown', unblock, true);
      context.removeEventListener('statechange', onStateChange);
      context.close();
    };
  });
</script>

<div class="board-main" data-test-id="board-panel">
  {#if board.opened}
    <div class="drawing" bind:this={drawing}>
      <!-- eslint-disable-next-line svelte/no-at-html-tags - sent by the local Renode -->
      {@html board.opened.svg}
    </div>
    <button
      class="sound"
      data-test-id="board-sound-btn"
      aria-pressed={!board.muted}
      title={board.muted ? 'Unmute buzzer' : 'Mute buzzer'}
      onclick={() => (board.muted = !board.muted)}
    >
      {#if board.muted}<VolumeX size={14} />{:else}<Volume2 size={14} />{/if}
      {#if blocked && !board.muted}<span>Click anywhere for sound</span>{/if}
      {#if !blocked && frequency > 0}<span>{Math.round(frequency)} Hz</span>{/if}
    </button>
  {:else}
    <div class="empty">No board</div>
  {/if}
</div>

<style>
  .board-main {
    position: relative;
    height: 100%;
    background-color: #171717;
    color: #9e9ea4;
    font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
    font-size: 11px;
  }

  .drawing {
    box-sizing: border-box;
    height: 100%;
    padding: 8px 8px 30px;
  }

  .drawing :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .sound {
    all: unset;
    position: absolute;
    left: 10px;
    bottom: 8px;
    display: flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }

  .sound:hover,
  .sound:focus-visible {
    color: #ececee;
  }

  .empty {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-size: 12px;
  }
</style>
