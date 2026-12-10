/**
 * Fundalul în mișcare din capul paginii: patru pete de lumină care plutesc încet.
 * Stă pe loc când sistemul cere mișcare redusă (regula globală din theme.css).
 */
export function FieldLayer() {
  return (
    <div className="field-layer" aria-hidden="true">
      <span className="blob b1" />
      <span className="blob b2" />
      <span className="blob b3" />
      <span className="blob b4" />
    </div>
  );
}
