import { Download } from 'lucide-react';

interface InstallGuideProps {
  onDownloadWebApp: () => void;
  isDownloadingWebApp: boolean;
}

export function InstallGuide({
  onDownloadWebApp,
  isDownloadingWebApp,
}: InstallGuideProps) {
  return (
    <section id="instalacion" className="space-y-6 pb-8">
      <div className="space-y-1.5 max-w-2xl">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F3F4F6]">
          App de Escritorio independiente (Menú de Inicio, bandeja y Quick Tunnel)
        </h2>
        <p className="text-sm text-[#9CA3AF]">
          Instala MartTracks Escritorio como programa independiente con navegador interno propio (sin usar
          Chrome ni Edge), icono en la barra inferior del escritorio y enlace público Cloudflare Quick
          Tunnel.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#12151B] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="font-mono text-xs font-semibold text-[#E5482B]">01.</p>
            <h3 className="font-display text-base font-semibold text-[#F3F4F6]">
              Instalador para PC
            </h3>
            <p className="text-xs leading-relaxed text-[#9CA3AF]">
              Descarga el paquete <span className="font-mono text-[#D1D5DB]">.zip</span>, extráelo y
              ejecuta <span className="font-mono text-[#D1D5DB]">Instalar-Windows.bat</span> (o{' '}
              <span className="font-mono text-[#D1D5DB]">./iniciar-mac-linux.sh</span> en Mac/Linux).
              Solo requiere <span className="font-mono text-[#D1D5DB]">Node.js 18+</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadWebApp}
            disabled={isDownloadingWebApp}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E5482B] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-55 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isDownloadingWebApp ? 'Empaquetando...' : 'Descargar WebApp (.zip)'}</span>
          </button>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#12151B] p-5 space-y-2">
          <p className="font-mono text-xs font-semibold text-[#E5482B]">02.</p>
          <h3 className="font-display text-base font-semibold text-[#F3F4F6]">
            Navegador interno y bandeja del sistema
          </h3>
          <p className="text-xs leading-relaxed text-[#9CA3AF]">
            Aparece en el <span className="text-[#D1D5DB] font-medium">Menú de Inicio</span> (con
            acceso directo en Escritorio opcional), abre enlaces y búsquedas en su{' '}
            <span className="text-[#D1D5DB] font-medium">propia ventana</span> y permanece activo en la{' '}
            <span className="text-[#D1D5DB] font-medium">barra inferior</span> junto al reloj para
            abrir o cerrar cuando quieras.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#12151B] p-5 space-y-2">
          <p className="font-mono text-xs font-semibold text-[#E5482B]">03.</p>
          <h3 className="font-display text-base font-semibold text-[#F3F4F6]">
            Paquetes automáticos PC en GitHub
          </h3>
          <p className="text-xs leading-relaxed text-[#9CA3AF]">
            Al subir cambios a GitHub, el workflow de{' '}
            <span className="font-mono text-[#D1D5DB]">Actions</span> verifica el código y empaqueta
            automáticamente{' '}
            <span className="font-mono text-[#D1D5DB]">MartTracks-Escritorio-PC.zip</span> y{' '}
            <span className="font-mono text-[#D1D5DB]">MartTracks-Escritorio-Mac-Linux.tar.gz</span>{' '}
            (descargables en Actions y Releases).
          </p>
        </div>
      </div>
    </section>
  );
}
