export default function Loader({ visible, text }) {
  if (!visible) return null;

  const isPaperGeneration = /generating question paper/i.test(text || '');

  return (
    <div className="loader">
      {isPaperGeneration ? (
        <div className="paper-writing-loader" aria-hidden="true">
          <div className="paper-sheet">
            <div className="writing-line line-1"></div>
            <div className="writing-line line-2"></div>
            <div className="writing-line line-3"></div>
            <div className="pen"></div>
          </div>
        </div>
      ) : (
        <div className="spinner"></div>
      )}
      <p>{text || 'Processing...'}</p>
    </div>
  );
}
