// The picture fixtures are bundled as bytes (esbuild's binary loader; see e2e.cjs).
declare module "*.png" {
  const bytes: Uint8Array;
  export default bytes;
}
declare module "*.jpg" {
  const bytes: Uint8Array;
  export default bytes;
}
declare module "*.gif" {
  const bytes: Uint8Array;
  export default bytes;
}
