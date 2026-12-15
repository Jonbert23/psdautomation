declare module "imagetracerjs" {
  interface TraceData {
    layers: unknown[][];
    palette: { r: number; g: number; b: number; a: number }[];
    width: number;
    height: number;
  }
  const ImageTracer: {
    imagedataToTracedata(imgd: { width: number; height: number; data: Uint8ClampedArray }, options: Record<string, unknown>): TraceData;
    svgpathstring(td: TraceData, layer: number, path: number, options: Record<string, unknown>): string;
    checkoptions(options: Record<string, unknown>): Record<string, unknown>;
  };
  export default ImageTracer;
}
