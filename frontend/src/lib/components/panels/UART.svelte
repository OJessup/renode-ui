<script lang="ts">
  import { getRenodeWSManager, openUARTsManager, type PanelType } from '$lib/store.svelte';
  import { Ellipsis } from '@lucide/svelte';
  import Select from './Select.svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import Term from './Term.svelte';
  import type { DockviewPanelApi } from 'dockview-core';

  interface Props {
    panelType: PanelType;
    api: DockviewPanelApi;
    predefinedMachine?: string;
    predefinedUart?: string;
  }

  const {
    panelType,
    api,
    predefinedMachine = 'Machines',
    predefinedUart = 'UARTs',
  }: Props = $props();

  type UARTInputSender = (payload: string) => void;

  let machines: string[] = $state([]);
  let uarts = new SvelteMap<string, string[]>();
  let uartSender = $state<UARTInputSender | undefined>(undefined);
  let draft = $state('');
  let sentMessages = $state<string[]>([]);

  // svelte-ignore state_referenced_locally - tab props do not change
  let selectedMachine = $state(predefinedMachine);
  // svelte-ignore state_referenced_locally - tab props do not change
  let selectedUART = $state(predefinedUart);

  const availableMachinesAndUARTS = async () => {
    machines = await getRenodeWSManager().getMachines();
    for (const mach of machines) {
      const machUARTs = await getRenodeWSManager().getUarts(mach);
      uarts.set(mach, machUARTs);
    }
  };

  const setUARTSender = (sender: UARTInputSender | undefined) => {
    uartSender = sender;
  };

  const sendInput = (event: SubmitEvent) => {
    event.preventDefault();
    if (!uartSender) {
      return;
    }

    const message = draft.replace(/[\r\n]+$/, '');
    uartSender(`${message}\r\n`);
    sentMessages = [...sentMessages, message].slice(-50);
    draft = '';
  };
</script>

<div class="uart-main">
  {#await availableMachinesAndUARTS() then}
    {#if machines.length !== 0}
      <div class="uart-subheader">
        <div class="left-group">
          <Select header="Machine selection" items={machines} bind:selectedItem={selectedMachine} />
          <Select
            header="UART selection"
            items={uarts.get(selectedMachine) ?? []}
            bind:selectedItem={selectedUART}
          />
        </div>

        <div class="right-group">
          <span class="input-hint">Received output stays separate from sent input</span>
          <Ellipsis size={16} color="#9E9EA4" />
        </div>
      </div>
      {#if selectedMachine !== 'Machines' && selectedUART !== 'UARTs'}
        {@const port = openUARTsManager.get(selectedMachine)?.[selectedUART]}
        {#if port}
          {#key [selectedUART, selectedMachine]}
            <div class="uart-io">
              <div class="uart-receive" data-test-id="UART receive output">
                <Term
                  {panelType}
                  {api}
                  {port}
                  predefinedUart={selectedUART}
                  onSendReady={setUARTSender}
                />
              </div>

              <section class="uart-send-pane" aria-label="UART send input">
                <div class="send-pane-header">
                  <strong>Send / input</strong>
                  <span>Enter sends one CRLF</span>
                </div>

                <div class="sent-history" data-test-id="UART sent history" aria-live="polite">
                  {#if sentMessages.length === 0}
                    <span class="send-placeholder">Sent commands appear here</span>
                  {:else}
                    {#each sentMessages as message}
                      <div class="sent-message"><span>&gt;</span> {message}</div>
                    {/each}
                  {/if}
                </div>

                <form class="send-form" onsubmit={sendInput}>
                  <label>
                    Input
                    <input
                      data-test-id="UART input"
                      type="text"
                      bind:value={draft}
                      autocomplete="off"
                      spellcheck="false"
                      disabled={!uartSender}
                    />
                  </label>
                  <button data-test-id="UART send-btn" type="submit" disabled={!uartSender}>
                    Send
                  </button>
                </form>
              </section>
            </div>
          {/key}
        {:else}
          <div class="empty">No ports open for this UART</div>
        {/if}
      {:else}
        <div class="empty">Select machine and UART</div>
      {/if}
    {:else}
      <div class="empty">No machines</div>
    {/if}
  {:catch e}
    <div class="empty">Could not load machines: {e}</div>
  {/await}
</div>

<style>
  .uart-subheader {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    background-color: #171717;
    border-width: 1px 0px 1px 0px;
    border-style: solid;
    border-color: #242424;
    padding: 3px 6px 3px 6px;
    align-items: center;
  }

  .left-group {
    gap: 6px;
    display: flex;
  }

  .right-group {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .input-hint {
    color: #9e9ea4;
    font-size: 11px;
    white-space: nowrap;
  }

  .uart-io {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .uart-receive {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  .uart-send-pane {
    display: flex;
    flex: 0 0 140px;
    flex-direction: column;
    min-height: 110px;
    border-top: 1px solid #343438;
    background: #171717;
  }

  .send-pane-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 5px 8px;
    color: #e4e4e7;
    font-size: 12px;
  }

  .send-pane-header span,
  .send-placeholder {
    color: #9e9ea4;
  }

  .sent-history {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 2px 8px;
    color: #d4d4d8;
    font-family: monospace;
    font-size: 12px;
  }

  .sent-message {
    overflow-wrap: anywhere;
  }

  .sent-message span {
    color: #a3a3a3;
  }

  .send-form {
    display: flex;
    align-items: end;
    gap: 8px;
    padding: 6px 8px 8px;
    border-top: 1px solid #29292d;
  }

  .send-form label {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    color: #a1a1aa;
    font-size: 11px;
  }

  .send-form input {
    width: 100%;
    box-sizing: border-box;
    padding: 5px 7px;
    border: 1px solid #52525b;
    border-radius: 3px;
    background: #0f0f10;
    color: #f4f4f5;
    font: 13px monospace;
  }

  .send-form input:focus {
    border-color: #8b8b94;
    outline: none;
  }

  .send-form button {
    padding: 5px 12px;
    border: 1px solid #52525b;
    border-radius: 3px;
    background: #27272a;
    color: #f4f4f5;
    cursor: pointer;
  }

  .send-form button:disabled {
    cursor: default;
    opacity: 0.5;
  }

  .empty {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100%;
    color: white;
  }

  .uart-main {
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 100%;
  }
</style>
