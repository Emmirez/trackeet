// Renders a help guide's simple text format safely (no HTML):
//   blank line = new paragraph · "1." lines = numbered steps · "- " lines = bullets · **bold** · *italic*

const inline = (text, keyBase) =>
  String(text)
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
    .filter(Boolean)
    .map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={`${keyBase}-${i}`} className="font-semibold text-gray-900 dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return <em key={`${keyBase}-${i}`}>{part.slice(1, -1)}</em>;
      }
      return <span key={`${keyBase}-${i}`}>{part}</span>;
    });

export default function HelpBody({ text = "" }) {
  const blocks = String(text).replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
      {blocks.map((block, bi) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.every((l) => /^\d+[.)]\s/.test(l))) {
          return (
            <ol key={bi} className="space-y-2">
              {lines.map((l, li) => (
                <li key={li} className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                    {li + 1}
                  </span>
                  <span className="flex-1">{inline(l.replace(/^\d+[.)]\s/, ""), `${bi}-${li}`)}</span>
                </li>
              ))}
            </ol>
          );
        }
        if (lines.every((l) => /^[-•]\s/.test(l))) {
          return (
            <ul key={bi} className="space-y-1.5">
              {lines.map((l, li) => (
                <li key={li} className="flex gap-2">
                  <span className="text-purple-500 mt-0.5">•</span>
                  <span className="flex-1">{inline(l.replace(/^[-•]\s/, ""), `${bi}-${li}`)}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bi}>
            {lines.map((l, li) => (
              <span key={li}>
                {inline(l, `${bi}-${li}`)}
                {li < lines.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}