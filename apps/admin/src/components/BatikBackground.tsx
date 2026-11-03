export default function BatikBackground() {
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div
        className="absolute inset-x-0 -inset-y-[360px] animate-batik-drift"
        style={{
          backgroundImage: "url('/floral-pattern.jpg')",
          backgroundSize: "360px 360px",
          backgroundRepeat: "repeat",
          opacity: 0.18,
          mixBlendMode: "multiply",
        }}
      />
    </div>
  );
}
