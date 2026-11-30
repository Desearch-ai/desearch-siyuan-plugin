import {Plugin, Setting, Dialog, getFrontend, showMessage} from 'siyuan';
import {searchWeb, SearchError} from './mcp';

export default class DesearchPlugin extends Plugin {
  private apiKey = '';
  private dialogs = new Set<Dialog>();
  private requests = new Set<AbortController>();
  private keyInput?: HTMLInputElement;

  onload() {
    if (!['desktop', 'desktop-window', 'browser-desktop'].includes(getFrontend())) return;
    if (window.siyuan.config?.readonly || window.siyuan.isPublish) return;
    this.setting = new Setting({confirmCallback: () => {
      this.requests.forEach(request => request.abort());
      this.apiKey = this.keyInput?.value.trim() ?? '';
      if (this.keyInput) this.keyInput.value = '';
      showMessage(this.apiKey ? 'Desearch key applied for this session.' : 'Desearch key cleared.');
    }, destroyCallback: () => {if (this.keyInput) this.keyInput.value = '';}});
    this.setting.addItem({title: 'Desearch API key',
      description: 'Used only for searches at mcp.desearch.ai. Kept in memory; re-enter after reload. Leave empty and confirm to clear. Get a key at console.desearch.ai.',
      createActionElement: () => {
        const input = document.createElement('input');
        input.type = 'password';
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.className = 'b3-text-field';
        input.setAttribute('aria-label', 'Desearch API key');
        input.placeholder = this.apiKey ? 'Key configured for this session' : 'Enter API key';
        this.keyInput = input;
        return input;
      }});
    this.addTopBar({id: 'desearch-search', icon: 'iconSearch', title: 'Desearch web search',
      callback: () => this.openSearch()});
  }

  private openSearch() {
    let controller: AbortController | undefined;
    let closed = false;
    const dialog = new Dialog({title: 'Desearch web search', width: '640px', height: 'min(640px, calc(100dvh - 48px))',
      content: '<div class="b3-dialog__content" style="display:flex;flex:1;min-height:0"><form class="desearch-form" style="display:flex;flex-direction:column;min-height:0;width:100%"><div style="flex-shrink:0"><label>Search the web<input class="b3-text-field fn__block" name="query" aria-label="Search the web" maxlength="2000" required></label><p>Queries are sent to Desearch. Open a source link to visit its website.</p><button class="b3-button" type="submit">Search</button> <button class="b3-button b3-button--outline" type="button" data-settings>API key settings</button><p role="status" aria-live="polite"></p></div><ol data-results tabindex="0" aria-label="Search results" style="flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0;padding:0 12px 0 28px;overflow-wrap:anywhere"></ol></form></div>',
      destroyCallback: () => {closed = true; controller?.abort(); if (controller) this.requests.delete(controller); this.dialogs.delete(dialog);}});
    dialog.element.querySelector<HTMLElement>('.b3-dialog__container')!.style.maxHeight = 'calc(100dvh - 48px)';
    const body = dialog.element.querySelector<HTMLElement>('.b3-dialog__body')!;
    Object.assign(body.style, {display: 'flex', flex: '1 1 auto', minHeight: '0', overflow: 'hidden'});
    this.dialogs.add(dialog);
    const form = dialog.element.querySelector('form')!;
    const query = form.querySelector<HTMLInputElement>('input')!;
    const button = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    const status = form.querySelector<HTMLElement>('[role=status]')!;
    const results = form.querySelector<HTMLElement>('[data-results]')!;
    form.querySelector('[data-settings]')!.addEventListener('click', () => this.openSetting());
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      results.replaceChildren();
      button.disabled = true;
      status.textContent = 'Searching…';
      controller = new AbortController();
      const request = controller;
      this.requests.add(request);
      try {
        const sources = await searchWeb(this.apiKey, query.value, request.signal);
        if (closed || request.signal.aborted) return;
        status.textContent = sources.length ? `${sources.length} sources` : 'No sources found. Try another query.';
        for (const source of sources) {
          const item = document.createElement('li');
          item.style.marginBlock = '12px';
          const link = document.createElement('a');
          link.textContent = source.title;
          link.href = source.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          const detail = document.createElement('p');
          detail.textContent = source.snippet;
          item.append(link, detail);
          results.append(item);
        }
      } catch (error) {
        if (!closed) status.textContent = request.signal.aborted ? 'Search cancelled. Try again.' : error instanceof SearchError ? error.message : 'Search failed. Please try again.';
      } finally {this.requests.delete(request); button.disabled = false;}
    });
    query.focus();
  }

  onunload() {
    this.requests.forEach(request => request.abort());
    for (const dialog of this.dialogs) dialog.destroy();
    this.dialogs.clear();
    this.requests.clear();
    this.apiKey = '';
    if (this.keyInput) this.keyInput.value = '';
  }
}
