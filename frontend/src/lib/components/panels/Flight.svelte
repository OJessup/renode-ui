<script lang="ts">
  import { onMount } from 'svelte';
  import { flight, type FlightSample } from '$lib/flight.svelte';
  import { decrementLoadingTerminalsAmount } from '$lib/store.svelte';

  const LEFT = 48;
  const RIGHT = 16;
  const TOP = 8;
  const BOTTOM = 6;
  const MIN_SPAN_S = 10;

  interface Plot {
    id: string;
    title: string;
    unit: string;
    digits: number;
    value: (s: FlightSample) => number;
    // What the axis covers at least
    range: [number, number];
  }

  const plots: Plot[] = [
    {
      id: 'height',
      title: 'Altitude',
      unit: 'm',
      digits: 0,
      value: (s) => s.height,
      range: [0, 100],
    },
    {
      id: 'speed',
      title: 'Vertical velocity',
      unit: 'm/s',
      digits: 1,
      value: (s) => s.speed,
      range: [0, 50],
    },
    {
      id: 'airbrakes',
      title: 'Airbrake deployment',
      unit: '%',
      digits: 0,
      value: (s) => 100 * s.airbrakes,
      range: [0, 100],
    },
  ];

  let width = $state(0);
  let heights = $state([0, 0, 0]);
  let hoverX = $state<number | null>(null);

  const last = $derived(flight.samples.at(-1));
  const span = $derived(Math.max(MIN_SPAN_S, last?.time ?? 0));
  const x = (time: number) => LEFT + (time / span) * Math.max(0, width - LEFT - RIGHT);

  // The sample under the pointer, or else the latest.
  const hovered = $derived.by(() => {
    if (hoverX === null || !last) return null;
    const time = ((hoverX - LEFT) / Math.max(1, width - LEFT - RIGHT)) * span;
    if (time < 0 || time > last.time) return null;
    let low = 0;
    let high = flight.samples.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (flight.samples[middle].time < time) low = middle + 1;
      else high = middle;
    }
    return flight.samples[low];
  });
  const shown = $derived(hovered ?? last ?? flight.now);

  const ticks = (low: number, high: number, count: number) => {
    const rough = (high - low) / count;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
    const result = [];
    for (let i = Math.ceil(low / step); i * step <= high + step * 1e-6; i++)
      result.push(i * step + 0); // not -0
    return result;
  };

  const layout = (plot: Plot, height: number) => {
    let [low, high] = plot.range;
    for (const s of flight.samples) {
      low = Math.min(low, plot.value(s));
      high = Math.max(high, plot.value(s));
    }
    // Room for the marks and their labels
    if (plot.id !== 'airbrakes') {
      high += 0.14 * (high - low);
      if (low < 0) low -= 0.05 * (high - low);
    }
    const inner = Math.max(0, height - TOP - BOTTOM);
    const y = (v: number) => TOP + (1 - (v - low) / (high - low)) * inner;
    const path = flight.samples
      .map((s, i) => `${i ? 'L' : 'M'}${x(s.time).toFixed(1)},${y(plot.value(s)).toFixed(1)}`)
      .join('');
    return { y, path, ticks: ticks(low, high, Math.max(2, Math.min(5, inner / 28))) };
  };

  const marks = $derived(
    flight.events.flatMap((e) => {
      if (e.text === 'Apogee') return [{ ...e, label: `Apogee ${format(e.height, 0)} m` }];
      const chute = e.text.match(/^(\w+) charge fired/);
      return chute ? [{ ...e, label: `${chute[1]} fired` }] : [];
    }),
  );

  const format = (v: number, digits: number) => {
    const text = v.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    return /^-[0.]+$/.test(text) ? text.slice(1) : text;
  };

  const status = $derived.by(() => {
    if (!flight.now) return '';
    if (hovered) return `T+${hovered.time.toFixed(1)} s`;
    const phase = flight.now.phase[0].toUpperCase() + flight.now.phase.slice(1);
    const time = flight.now.phase === 'landed' ? last?.time : flight.now.time;
    return flight.now.launched ? `${phase} · T+${(time ?? 0).toFixed(1)} s` : phase;
  });

  onMount(() => decrementLoadingTerminalsAmount());
</script>

<div class="flight-main" data-test-id="flight-panel">
  {#if flight.now && shown}
    <div class="status" data-test-id="flight-status">{status}</div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="plots"
      bind:clientWidth={width}
      onpointermove={(e) => (hoverX = e.clientX - e.currentTarget.getBoundingClientRect().left)}
      onpointerleave={() => (hoverX = null)}
    >
      {#each plots as plot, i (plot.id)}
        {@const { y, path, ticks: levels } = layout(plot, heights[i])}
        <div class="heading">
          <span>{plot.title}</span>
          <span class="value" data-test-id={`flight-${plot.id}`}>
            {format(plot.value(shown), plot.digits)}
            {plot.unit}
          </span>
        </div>
        <div class="plot" bind:clientHeight={heights[i]}>
          <svg {width} height={heights[i]} role="img" aria-label={plot.title}>
            {#each levels as level (level)}
              <line
                class="grid"
                class:zero={level === 0}
                x1={LEFT}
                x2={width - RIGHT}
                y1={y(level)}
                y2={y(level)}
              />
              <text class="tick" x={LEFT - 8} y={y(level)} dy="0.35em" text-anchor="end">
                {level.toLocaleString('en-US')}
              </text>
            {/each}
            <path class="line" d={path} />
            {#if plot.id === 'height'}
              {#each marks as mark, n (n)}
                {@const apogee = mark.text === 'Apogee'}
                {@const left = apogee || x(mark.time) > width - 100}
                <circle class="mark" cx={x(mark.time)} cy={y(mark.height)} r="4" />
                <text
                  class="label"
                  x={x(mark.time) + (apogee ? 4 : left ? -10 : 10)}
                  y={y(mark.height) - (apogee ? 10 : 0)}
                  text-anchor={left ? 'end' : 'start'}
                >
                  {mark.label}
                </text>
              {/each}
            {/if}
            {#if hovered}
              <line
                class="cursor"
                x1={x(hovered.time)}
                x2={x(hovered.time)}
                y1={TOP}
                y2={heights[i] - BOTTOM}
              />
            {/if}
            {#if hovered || last}
              <circle class="mark" cx={x(shown.time)} cy={y(plot.value(shown))} r="4" />
            {/if}
          </svg>
        </div>
      {/each}
      <svg class="time" {width} height="30" aria-hidden="true">
        {#each ticks(0, span, Math.max(2, Math.min(8, width / 90))) as time (time)}
          <text class="tick" x={x(time)} y="10" text-anchor="middle">{time}</text>
        {/each}
        <text class="tick" x={(LEFT + width - RIGHT) / 2} y="25" text-anchor="middle">
          Time since ignition (s)
        </text>
      </svg>
    </div>
  {:else}
    <div class="empty">No flight</div>
  {/if}
</div>

<style>
  .flight-main {
    position: relative;
    box-sizing: border-box;
    height: 100%;
    padding: 8px 0 4px;
    background-color: #171717;
    color: #9e9ea4;
    font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
    font-size: 11px;
  }

  .status {
    position: absolute;
    top: 10px;
    right: 16px;
    font-variant-numeric: tabular-nums;
  }

  .plots {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
  }

  .heading {
    display: flex;
    gap: 8px;
    padding-left: 12px;
    font-size: 12px;
    line-height: 18px;
  }

  .value {
    color: #ececee;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .plot {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden;
  }

  svg {
    display: block;
  }

  .time {
    flex: none;
  }

  .grid {
    stroke: #2b2b2d;
  }

  .grid.zero {
    stroke: #4a4a4d;
  }

  .cursor {
    stroke: #77777c;
  }

  .line {
    fill: none;
    stroke: #eb6c00;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }

  .mark {
    fill: #eb6c00;
    stroke: #171717;
    stroke-width: 2;
  }

  .tick {
    fill: #9e9ea4;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }

  .label {
    fill: #ececee;
    paint-order: stroke;
    stroke: #171717;
    stroke-width: 4;
  }

  .empty {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-size: 12px;
  }
</style>
