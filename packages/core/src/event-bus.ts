import { serializeEvent, type EngineEvent } from './events.js';

export type EventListener = (event: EngineEvent) => void;

export class EventBus {
  private readonly listeners = new Set<EventListener>();

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: EngineEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  pipeNdjson(writeLine: (line: string) => void): () => void {
    return this.subscribe((event) => {
      writeLine(serializeEvent(event));
    });
  }
}
