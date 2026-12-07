export default function BackgroundVideo({ className }) {
  return (
    <video className={className} autoPlay loop muted playsInline preload="metadata" aria-hidden="true" tabIndex="-1">
      <source src="/maptech-background.mp4" type="video/mp4" />
    </video>
  );
}
