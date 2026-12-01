// Lien d'activation + QR, générés localement (aucun service externe : le lien est un secret).
// Imprimable seul (feuille remise à l'observateur) grâce aux styles d'impression.

import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { fDateHeure } from '../lib/format';

export function QrLien({ code, bureau, lien, expire_le }: { code: string; bureau?: string | null; lien: string; expire_le?: string | null }) {
  const [svg, setSvg] = useState('');
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    let actif = true;
    QRCode.toString(lien, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0D2218', light: '#FFFFFF' } })
      .then((s) => actif && setSvg(s))
      .catch(() => actif && setSvg(''));
    return () => {
      actif = false;
    };
  }, [lien]);

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      /* presse-papiers refusé : le lien reste sélectionnable */
    }
  };

  return (
    <section className="carte qr imprimable" aria-label={`Lien d'activation de ${code}`}>
      <div className="qr-image" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="qr-texte">
        <p className="qr-code">{code}</p>
        {bureau && <p>{bureau}</p>}
        <p className="aide">Scanner avec le téléphone de l'observateur. Lien à usage unique, {expire_le ? `valable jusqu'au ${fDateHeure(expire_le)}` : 'valable 48 h après sa création'}.</p>
        <input className="lien" readOnly value={lien} onFocus={(e) => e.currentTarget.select()} aria-label="Lien d'activation" />
        <div className="actions non-imprimable">
          <button className="btn" onClick={copier}>{copie ? 'Copié ✓' : 'Copier le lien'}</button>
          <button className="btn btn-discret" onClick={() => window.print()}>Imprimer</button>
        </div>
        <p className="aide non-imprimable">Transmettez-le par un canal sûr : quiconque l'ouvre en premier devient ce téléphone.</p>
      </div>
    </section>
  );
}
