import Pipeline from '../../../src/pipeline/pipeline';
import {
  PipelineProcessor,
  ProcessorType,
} from '../../../src/pipeline/processor';

class NoopProcessor extends PipelineProcessor<string, any> {
  get type(): ProcessorType {
    return null;
  }
  _process(data: string): string {
    return data;
  }
}

class StringProcessor extends PipelineProcessor<string, any> {
  type: ProcessorType = ProcessorType.Transformer;
  _process(data: string): string {
    return data;
  }
}

class SubStrProcessor extends PipelineProcessor<string, any> {
  type: ProcessorType = ProcessorType.Transformer;
  _process(data: string): string {
    return data.substr(1);
  }
}

class NumberProcessor extends PipelineProcessor<number, { acc: number }> {
  type: ProcessorType = ProcessorType.Transformer;
  _process(data: number): number {
    return data + (this.props.acc || 2);
  }
}

class TypedNumberProcessor extends PipelineProcessor<number, { acc: number }> {
  constructor(readonly type: ProcessorType, props: { acc: number }) {
    super(props);
  }
  _process(data: number): number | Promise<number> {
    return data + this.props.acc;
  }
}

// Each call waits until the test resolves it, like a slow server request.
class DeferredNumberProcessor extends TypedNumberProcessor {
  calls: (() => void)[] = [];
  _process(data: number): Promise<number> {
    const result = data + this.props.acc;
    return new Promise((resolve) => this.calls.push(() => resolve(result)));
  }
}

describe('Pipeline', () => {
  it('should init with value', () => {
    const pipeline = new Pipeline();
    expect(pipeline.steps).toHaveLength(0);
  });

  it('should not register a processor without type', () => {
    const pipeline = new Pipeline();

    expect(() => {
      pipeline.register(new NoopProcessor());
    }).toThrow(Error);

    expect(pipeline.steps).toHaveLength(0);
  });

  it('should register and process a processor', async () => {
    const pipeline = new Pipeline();
    pipeline.register(new StringProcessor());

    expect(pipeline.steps).toHaveLength(1);
    expect(await pipeline.process('Hello!')).toBe('Hello!');
  });

  it('should should call afterRegister', async () => {
    const callback = jest.fn();
    const pipeline = new Pipeline();
    pipeline.on('afterRegister', callback);
    pipeline.register(new StringProcessor());
    expect(callback).toBeCalledTimes(1);
  });

  it('should unregister a processor', async () => {
    const pipeline = new Pipeline();
    const proc = new StringProcessor();
    pipeline.register(proc);
    expect(pipeline.steps).toHaveLength(1);
    pipeline.unregister(null);
    expect(pipeline.steps).toHaveLength(1);
    pipeline.unregister(new NoopProcessor());
    expect(pipeline.steps).toHaveLength(1);
    pipeline.unregister(proc);
    expect(pipeline.steps).toHaveLength(0);
  });

  it('should register and process processors', async () => {
    const pipeline = new Pipeline();
    pipeline.register(new SubStrProcessor());
    pipeline.register(new SubStrProcessor());

    expect(pipeline.steps).toHaveLength(2);
    expect(await pipeline.process('Hello World')).toBe('llo World');
  });

  it('should register and process number processors', async () => {
    const pipeline = new Pipeline();
    pipeline.register(new NumberProcessor());
    pipeline.register(new NumberProcessor());

    expect(pipeline.steps).toHaveLength(2);
    expect(await pipeline.process(4)).toBe(8);
  });

  it('should register processors using the constructor', async () => {
    const pipeline = new Pipeline([
      new NumberProcessor(),
      new NumberProcessor(),
    ]);

    expect(pipeline.steps).toHaveLength(2);
    expect(await pipeline.process(4)).toBe(8);
  });

  it('should trigger callbacks when props are updated', async () => {
    const p1 = new NumberProcessor({ acc: 2 });
    const p2 = new NumberProcessor({ acc: 3 });
    const pipeline = new Pipeline([p1, p2]);

    expect(await pipeline.process(4)).toBe(9);

    const updatedCallback = jest.fn();
    const propsUpdatedCallback = jest.fn();

    pipeline.on('updated', updatedCallback);
    pipeline.on('propsUpdated', propsUpdatedCallback);

    p1.setProps({ acc: 5 });

    expect(updatedCallback).toBeCalledTimes(1);
    expect(propsUpdatedCallback).toBeCalledTimes(1);
    expect(await pipeline.process(4)).toBe(12);
  });

  it('should register processor with correct priority', async () => {
    const p1 = new NumberProcessor({ acc: 2 });
    const p2 = new NumberProcessor({ acc: 3 });
    const p3 = new NumberProcessor({ acc: 4 });

    const pipeline = new Pipeline();
    pipeline.register(p1, 2);
    pipeline.register(p2, 1);
    pipeline.register(p3);

    expect(pipeline.steps).toHaveLength(3);
    expect(pipeline.steps[0]).toBe(p2);
    expect(pipeline.steps[1]).toBe(p1);
    expect(pipeline.steps[2]).toBe(p3);
  });

  it('should cache the results', async () => {
    const p1 = new NumberProcessor({ acc: 2 });
    const p2 = new NumberProcessor({ acc: 3 });
    const p3 = new NumberProcessor({ acc: 4 });

    const callback1 = jest.fn();
    const callback2 = jest.fn();
    const callback3 = jest.fn();

    p1.on('afterProcess', callback1);
    p2.on('afterProcess', callback2);
    p3.on('afterProcess', callback3);

    const pipeline = new Pipeline();
    pipeline.register(p1);
    pipeline.register(p2);
    pipeline.register(p3);

    // first process() should cache the results
    // and should not process them again
    const d1 = await pipeline.process(1);
    const d2 = await pipeline.process(1);
    const d3 = await pipeline.process(1);

    expect(callback1).toBeCalledTimes(1);
    expect(callback2).toBeCalledTimes(1);
    expect(callback3).toBeCalledTimes(1);
    expect(d1).toBe(d2);
    expect(d2).toBe(d3);
  });

  it('should clear cache and reprocess', async () => {
    const p1 = new NumberProcessor({ acc: 2 });
    const p2 = new NumberProcessor({ acc: 3 });
    const p3 = new NumberProcessor({ acc: 4 });

    const callback1 = jest.fn();
    const callback2 = jest.fn();
    const callback3 = jest.fn();

    p1.on('afterProcess', callback1);
    p2.on('afterProcess', callback2);
    p3.on('afterProcess', callback3);

    const pipeline = new Pipeline();
    pipeline.register(p1);
    pipeline.register(p2);
    pipeline.register(p3);

    // first process() should cache the results
    // and should not process them again
    await pipeline.process(1);
    pipeline.clearCache();
    await pipeline.process(1);
    pipeline.clearCache();
    await pipeline.process(1);

    expect(callback1).toBeCalledTimes(3);
    expect(callback2).toBeCalledTimes(3);
    expect(callback3).toBeCalledTimes(3);
  });

  it('should process the newly added processor', async () => {
    const p1 = new NumberProcessor({ acc: 2 });
    const p2 = new NumberProcessor({ acc: 3 });
    const p3 = new NumberProcessor({ acc: 4 });

    const callback1 = jest.fn();
    const callback2 = jest.fn();
    const callback3 = jest.fn();

    p1.on('afterProcess', callback1);
    p2.on('afterProcess', callback2);
    p3.on('afterProcess', callback3);

    const pipeline = new Pipeline();
    pipeline.register(p1);
    pipeline.register(p2);

    // first process() should cache the results
    // and should not process them again
    const d1 = await pipeline.process(2);
    const d2 = await pipeline.process(2);

    pipeline.register(p3);

    const d3 = await pipeline.process(2);

    expect(callback1).toBeCalledTimes(1);
    expect(callback2).toBeCalledTimes(1);
    expect(callback3).toBeCalledTimes(1);
    expect(d1).toBe(7);
    expect(d2).toBe(7);
    expect(d3).toBe(11);
  });

  it('should reprocess the steps after an unregistered processor', async () => {
    const transformer = new TypedNumberProcessor(ProcessorType.Transformer, {
      acc: 10,
    });
    const pipeline = new Pipeline([
      new TypedNumberProcessor(ProcessorType.Extractor, { acc: 1 }),
      transformer,
      new TypedNumberProcessor(ProcessorType.Limit, { acc: 100 }),
    ]);

    expect(await pipeline.process(0)).toBe(111);

    pipeline.unregister(transformer);

    expect(await pipeline.process(0)).toBe(101);
  });
});

describe('Pipeline changed while processing', () => {
  // Lets the pipeline reach the pending step, then resolves it
  async function resolvePending(processor: DeferredNumberProcessor) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    processor.calls.splice(0).forEach((resolve) => resolve());
  }

  it('should process a processor registered during a run', async () => {
    const extractor = new DeferredNumberProcessor(ProcessorType.Extractor, {
      acc: 1,
    });
    const pipeline = new Pipeline([
      extractor,
      new TypedNumberProcessor(ProcessorType.Limit, { acc: 100 }),
    ]);

    const first = pipeline.process(0);
    // e.g. the search plugin mounting while the data is still loading
    pipeline.register(
      new TypedNumberProcessor(ProcessorType.Filter, { acc: 10 }),
    );
    await resolvePending(extractor);
    expect(await first).toBe(101);

    const second = pipeline.process(0);
    await resolvePending(extractor);
    expect(await second).toBe(111);
  });

  it('should reprocess a processor whose props changed during a run', async () => {
    const transformer = new TypedNumberProcessor(ProcessorType.Transformer, {
      acc: 10,
    });
    const limit = new DeferredNumberProcessor(ProcessorType.Limit, {
      acc: 100,
    });
    const pipeline = new Pipeline([
      new TypedNumberProcessor(ProcessorType.Extractor, { acc: 1 }),
      transformer,
      limit,
    ]);

    const initial = pipeline.process(0);
    await resolvePending(limit);
    expect(await initial).toBe(111);

    limit.setProps({ acc: 200 });
    const first = pipeline.process(0);
    // changed after the first run has processed it
    transformer.setProps({ acc: 20 });
    await resolvePending(limit);
    expect(await first).toBe(211);

    const second = pipeline.process(0);
    await resolvePending(limit);
    expect(await second).toBe(221);
  });

  it('should not cache the output of a run that finishes after a newer run', async () => {
    const server = new DeferredNumberProcessor(ProcessorType.ServerFilter, {
      acc: 1,
    });
    const pipeline = new Pipeline([
      server,
      new TypedNumberProcessor(ProcessorType.Limit, { acc: 100 }),
    ]);

    const older = pipeline.process(0);
    // e.g. a new search keyword while the first request is in flight
    server.setProps({ acc: 2 });
    const newer = pipeline.process(0);
    const [resolveOlder, resolveNewer] = server.calls.splice(0);

    resolveNewer();
    expect(await newer).toBe(102);
    resolveOlder();
    await older;

    expect(await pipeline.process(0)).toBe(102);
    expect(server.calls).toHaveLength(0);
  });
});
