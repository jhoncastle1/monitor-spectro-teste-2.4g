#!/usr/bin/env bash
# ==========================================================================
# rssi-scan.sh — detector de movimento por variação de RSSI
# --------------------------------------------------------------------------
# Como funciona
#   1. Lê o nível de sinal (RSSI, em dBm) da interface WiFi associada.
#   2. Calibra uma linha de base com o ambiente parado.
#   3. Quando o RSSI cai mais que LIMIAR dB abaixo da base, imprime MOVIMENTO.
#   4. Recalibra a base devagar (média móvel), para acompanhar o ambiente.
#
# Requisitos
#   Linux, pacote `iw`, `awk`, `date` (coreutils).
#   Rode como root ou com sudo (o `iw` exige privilégio para alguns comandos).
#
# Uso
#   ./rssi-scan.sh            # usa wlan0
#   ./rssi-scan.sh wlp3s0     # usa outra interface
#   ./rssi-scan.sh wlan0 -8   # limiar de 8 dB
#
# Ajuste de sensibilidade
#   LIMIAR menor em módulo (ex.: -4)  -> detecta mais, com mais falso positivo
#   LIMIAR maior em módulo (ex.: -12) -> mais conservador, só eventos fortes
# ==========================================================================

set -u

IFACE="${1:-wlan0}"
LIMIAR="${2:--6}"        # queda em dBm que conta como movimento
BASE=0                   # linha de base calibrada (0 = ainda não calibrada)

if ! command -v iw >/dev/null 2>&1; then
  echo "erro: o pacote 'iw' não está instalado." >&2
  echo "      instale com: sudo apt install iw   (ou equivalente da sua distro)" >&2
  exit 1
fi

if ! ip link show "$IFACE" >/dev/null 2>&1; then
  echo "erro: interface '$IFACE' não existe." >&2
  echo "      interfaces disponíveis:" >&2
  ip -brief link | awk '{print "      - " $1}' >&2
  exit 1
fi

echo "interface=${IFACE}  limiar=${LIMIAR}dBm  (Ctrl+C para sair)"
echo "calibrando a linha de base com o ambiente parado..."

while true; do
  RSSI=$(iw dev "$IFACE" link 2>/dev/null | awk '/signal:/ {print $2}')

  if [ -z "$RSSI" ]; then
    echo "$(date +%T)  sem associação — placa fora de alcance ou desconectada"
    BASE=0
    sleep 1
    continue
  fi

  # no primeiro ciclo útil, calibra
  if [ "$BASE" -eq 0 ]; then
    BASE=$RSSI
    echo "$(date +%T)  base calibrada em ${BASE} dBm"
    sleep 1
    continue
  fi

  DELTA=$((RSSI - BASE))

  if [ "$DELTA" -lt "$LIMIAR" ]; then
    printf '%s  MOVIMENTO  %sdBm (agora %s, base %s)\n' \
      "$(date +%T)" "$DELTA" "$RSSI" "$BASE"
  else
    printf '%s  estável    %sdBm\n' "$(date +%T)" "$DELTA"
  fi

  # recalibra devagar: média móvel exponencial (fator 1/32)
  # mantém a base colada ao ambiente sem apagar eventos curtos
  BASE=$(( BASE + (RSSI - BASE) / 32 ))

  sleep 1
done
