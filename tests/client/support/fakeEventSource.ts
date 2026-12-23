/** Stand-in for the browser's EventSource, which jsdom does not provide. Tests drive its state. */
export class FakeEventSource extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];

  static get latest(): FakeEventSource {
    const latest = FakeEventSource.instances.at(-1);
    if (!latest) throw new Error('No EventSource was created');
    return latest;
  }

  readyState = FakeEventSource.CONNECTING;

  constructor(readonly url: string) {
    super();
    FakeEventSource.instances.push(this);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  open() {
    this.readyState = FakeEventSource.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  change() {
    this.dispatchEvent(new MessageEvent('changed'));
  }

  /** A dropped connection retries by itself; a non-200 reply closes the source for good. */
  fail(kind: 'dropped' | 'refused') {
    this.readyState = kind === 'dropped' ? FakeEventSource.CONNECTING : FakeEventSource.CLOSED;
    this.dispatchEvent(new Event('error'));
  }
}
