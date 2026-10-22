// Square photo for a dish; without a photo, a soft square with the dish's first letter.
export default function DishPhoto({ src, name, size }) {
  const style = size ? { width: size, height: size } : undefined;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="dish-photo" src={src} alt="" style={style} decoding="async" />;
  }
  return (
    <span className="dish-photo empty" style={style} aria-hidden="true">
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  );
}
