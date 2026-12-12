import type { ReactNode, Ref } from 'react';

export function ShelfHeader({ id, title, heading, back, children }: {
  id: string;
  title: string;
  heading: Ref<HTMLHeadingElement>;
  back?: () => void;
  children?: ReactNode;
}) {
  const label = <><span className="lobby-game-button-arrow" aria-hidden="true" />返回</>;
  return <header className="lobby-games-header">
    {back ? <button type="button" className="lobby-game-button lobby-games-back" onClick={back}>{label}</button>
      : <a className="lobby-game-button lobby-games-back" href={import.meta.env.BASE_URL} onClick={event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.location.hash = 'main';
      }}>{label}</a>}
    <h2 id={id} ref={heading} tabIndex={-1}>{title}</h2>
    <div className="lobby-games-controls">{children}</div>
  </header>;
}
