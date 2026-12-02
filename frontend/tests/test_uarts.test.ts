import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { enterCommand, getTerminalLocator, getTerminalTabLocator } from './utils';
import { test } from './fixtures';

async function openPanelDropdown(tabButton: Locator) {
  await tabButton.getByTestId('panel-dropdown-btn').click();
}

async function assertClearSuccessful(uart: Locator, uartTabBtn: Locator, monitor: Locator) {
  // All elements attached to the uart should be deleted - tab and terminal window.
  // After deletion monitor tab  should have 'data-active' attr.

  await Promise.all([
    expect(uart).toHaveCount(0),
    expect(uartTabBtn).toHaveCount(0),
    expect(monitor).not.toHaveCSS('display', 'none'),
  ]);
}

async function testX86UART(page: Page) {
  const machSelectBtn = page.getByTestId('Machine selection-btn');
  const uartSelectBtn = page.getByTestId('UART selection-btn');

  await expect(machSelectBtn).toBeVisible();
  await expect(uartSelectBtn).toBeVisible();

  await machSelectBtn.click();
  const selectMachOptions = machSelectBtn.locator('.items-list > button');
  await expect(selectMachOptions).toHaveCount(1);
  await expect(selectMachOptions.first(), 'First machine should be called `x86`').toContainText(
    'x86',
  );

  // close dropdown
  await machSelectBtn.click();

  // Now uarts list should be populated
  const uartSelectOptions = uartSelectBtn.locator('.items-list > button');
  await uartSelectBtn.click();
  await expect(uartSelectOptions.first(), `There should be only one UART available`).toHaveCount(1);
  await expect(
    uartSelectOptions.first(),
    'First available UART should be called `sysbus.uart`',
  ).toContainText('sysbus.uart');

  // hide dropdown
  await uartSelectBtn.click();
}

test('test open empty uarts page', async ({ page, fixtures: { loggerTabBtn } }) => {
  await loggerTabBtn.locator('.left-group').click();
  await expect(loggerTabBtn.locator('.group-item')).toHaveCount(0);

  await openPanelDropdown(loggerTabBtn);
  await loggerTabBtn.locator('.group').nth(1).locator('.group-item').first().click();
  await expect(page.locator('.uart-main .empty')).toHaveText('No machines');
});

test('test UARTs panel with machine with zero uarts', async ({
  page,
  fixtures: { loggerTabBtn, monitor },
}) => {
  await enterCommand(monitor, 'mach create');

  await openPanelDropdown(loggerTabBtn);
  await loggerTabBtn.locator('.group').nth(1).locator('.group-item').first().click();
  await expect(page.locator('.uart-main .empty')).toHaveText('Select machine and UART');
});

test('test running script, open uart and close it on button click', async ({
  page,
  fixtures: { monitor },
}) => {
  await enterCommand(monitor, 's @scripts/single-node/x86.resc');

  // wait for uarts to appear
  const uartBtn = await getTerminalTabLocator(page, 'UARTs-btn');

  const monitorBtn = await getTerminalTabLocator(page, 'Monitor-btn');
  await monitorBtn.click();
  await expect(monitor.getByText('(x86)')).toBeVisible();

  // go back to the uart
  await uartBtn.click();

  await testX86UART(page);

  const uart = await getTerminalLocator(page, 'UARTs');
  await uartBtn.getByTestId('close-panel-btn').click();

  await assertClearSuccessful(uart, uartBtn, monitor);
});

test('test UART send pane echoes edits and sends one CRLF without local RX echo', async ({
  page,
  fixtures: { monitor },
}) => {
  const sentFrames: string[] = [];
  const focusErrors: string[] = [];

  page.on('websocket', (socket) => {
    if (/\/telnet\/(?!29169$|29170$)\d+$/.test(new URL(socket.url()).pathname)) {
      socket.on('framesent', (frame) => sentFrames.push(String(frame.payload)));
    }
  });
  page.on('pageerror', (error) => {
    if (error.message.includes('setActive')) {
      focusErrors.push(error.message);
    }
  });

  await enterCommand(monitor, 's @scripts/single-node/x86.resc');
  const uart = await getTerminalLocator(page, 'UARTs');
  await uart.click();
  const input = page.getByTestId('UART input');
  const sentHistory = page.getByTestId('UART sent history');

  await expect(input).toBeEnabled();
  await input.pressSequentially('SelfTesX');
  await expect(input).toHaveValue('SelfTesX');
  await input.press('Backspace');
  await input.pressSequentially('t');
  await expect(input).toHaveValue('SelfTest');
  await expect(uart).not.toContainText('SelfTest');
  await expect(sentHistory).not.toContainText('SelfTest');
  expect(sentFrames).toHaveLength(0);

  await input.press('Enter');
  await expect.poll(() => sentFrames.length).toBe(1);
  expect(sentFrames).toEqual(['SelfTest\r\n']);
  await expect(sentHistory).toContainText('SelfTest');
  await expect(input).toHaveValue('');
  await expect(uart).not.toContainText('SelfTest');
  expect(focusErrors).toHaveLength(0);
});

test("test running script, open uart and close it by typing 'Clear' command", async ({
  page,
  fixtures: { monitor, monitorTabBtn },
}) => {
  await enterCommand(monitor, 's @scripts/single-node/x86.resc');

  const uartBtn = await getTerminalTabLocator(page, 'UARTs-btn');

  const monitorBtn = await getTerminalTabLocator(page, 'Monitor-btn');
  await monitorBtn.click();

  await expect(monitor.getByText('(x86)')).toBeVisible();
  await uartBtn.click();

  await testX86UART(page);
  const uart = await getTerminalLocator(page, 'UARTs');

  // Switch back to terminal and clear
  await monitorTabBtn.click();

  await enterCommand(monitor, 'Clear');
  await assertClearSuccessful(uart, uartBtn, monitor);
});
