const OPEN_DIALOG_SELECTOR =
  "[role='dialog'][data-state='open'], [role='alertdialog'][data-state='open']";

export function hasOpenDialog(): boolean {
  return document.querySelector(OPEN_DIALOG_SELECTOR) !== null;
}
