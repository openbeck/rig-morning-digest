import type { NightDigest } from '../digest/types.js';

export function DigestPage({ night, digest }: { night: string; digest: NightDigest }) {
  const rows = [...digest.rows].sort((a, b) => (a.job < b.job ? -1 : a.job > b.job ? 1 : 0));

  return (
    <>
      <h1>digest · {night}</h1>
      {rows.length === 0 ? (
        digest.malformedLines === 0 ? (
          <p class="mute">nothing ran</p>
        ) : (
          <p class="mute">no valid runs</p>
        )
      ) : (
        <table>
          <thead>
            <tr>
              <th>job</th>
              <th>owner</th>
              <th>runs</th>
              <th>retries</th>
              <th>last status</th>
              <th>last error</th>
              <th>first time</th>
              <th>last time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr class={row.lastStatus === 'fail' || row.retries >= 3 ? 'warn' : undefined}>
                <td>{row.job}</td>
                <td>{row.owner ?? '—'}</td>
                <td>{row.runs}</td>
                <td>{row.retries}</td>
                <td>{row.lastStatus}</td>
                <td>{row.lastError ?? '—'}</td>
                <td>{row.firstAt}</td>
                <td>{row.lastAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {digest.malformedLines > 0 && (
        <p class="mute">
          {digest.malformedLines} malformed {digest.malformedLines === 1 ? 'line' : 'lines'} ignored
        </p>
      )}
    </>
  );
}
