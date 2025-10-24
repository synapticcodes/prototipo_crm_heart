import styles from './instance-qr-modal.module.css'

type InstanceQrModalProps = {
  open: boolean
  onClose: () => void
  instanceName: string
  qrCode: string | null
  syncing?: boolean
}

export const InstanceQrModal = ({ open, onClose, instanceName, qrCode, syncing = false }: InstanceQrModalProps) => {
  if (!open) return null

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true">
      <div className={styles.modal}>
        <header className={styles.header}>
          <h2 className={styles.title}>Conectar {instanceName}</h2>
          <button type="button" className={styles.closeButton} onClick={onClose}>
            Fechar
          </button>
        </header>

        {qrCode ? (
          <>
            <img src={qrCode} alt={`QR Code ${instanceName}`} className={styles.qrImage} />
            {syncing ? <p className={styles.message}>Atualizando status da instância...</p> : null}
          </>
        ) : (
          <p className={styles.message}>QR Code ainda não disponível. Gere a conexão pelo Evolution API.</p>
        )}
      </div>
    </div>
  )
}
