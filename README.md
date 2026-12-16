# Monitor de Movimento por WiFi — Espectro 2,4 GHz

Painel que estima presença e movimento de pessoas a partir da variação do nível de
sinal WiFi (RSSI) na banda de 2,4 GHz.

> **Importante:** a página é uma demonstração. Todos os dados do painel são simulados —
> nenhum rádio é lido a partir dela. O `rssi-scan.sh` é a parte que fala com hardware.

## Como abrir

Não há build nem dependência: é HTML, CSS e JavaScript puros num arquivo só.

Abra o `index.html` direto no navegador, ou sirva localmente:

    python3 -m http.server 8000
    # depois acesse http://localhost:8000

## O painel

As **ondas circulares** são o modo principal. Treze arcos rodeiam o roteador, um por
canal, e a espessura de cada arco acompanha o nível daquele canal. A cada leitura um
pulso radial dispara para fora e deixa um rastro no anel do meio. Os pontos são as
assinaturas detectadas, posicionadas no raio correspondente ao dB medido, e o anel
verde marca o dB ideal de operação.

Quando algo se move perto do roteador, os arcos daquela faixa ficam vermelhos, os pontos
migram para dentro da zona interna, o núcleo acende com **ALGO PERTO** e o painel marca
**PROXIMIDADE**.

### Modos

| Modo | O que mostra |
|---|---|
| Ondas circulares | Radar com arcos por canal, pulsos radiais e assinaturas. |
| Tempo real | Barras por canal contra a base tracejada. |
| Manter pico | O máximo de cada canal, caindo 0,35 dB por ciclo. |
| Cascata | As últimas 46 varreduras empilhadas como faixas coloridas. |

## Controles

- **Calibrar sala vazia** — zera pico, cascata, ondas e registro.
- **Pausar leitura** — congela o ciclo sem apagar o estado.
- **Sensibilidade** — Baixa, Média ou Alta; muda o limiar em dBm.
- **Velocidade** — Lenta, Normal, Turbo ou Máxima; encurta o intervalo entre amostras
  até cerca de 0,25 s.
- **Som do sonar** — um ping a cada alerta de proximidade, mais agudo quanto mais perto.
  Precisa de um clique para ativar: os navegadores bloqueiam áudio até haver interação.

## Ligando num adaptador real

O `rssi-scan.sh` lê o RSSI de uma interface associada:

    chmod +x rssi-scan.sh
    sudo ./rssi-scan.sh wlan0 -8      # interface e limiar em dBm

Ele calibra a base no primeiro ciclo, imprime `MOVIMENTO` quando o sinal cai além do
limiar, e recalibra a base devagar com média móvel exponencial. Requer o pacote `iw`.

## Limites honestos

- **Não identifica pessoas.** O RSSI é um número só: não carrega nome, rosto nem MAC.
- **Uma placa, uma direção.** Localizar alguém numa sala exige três ou mais receptores.
- **Depende de movimento.** Alguém parado quase não altera o nível médio.
- **Não atravessa bem paredes densas.** Concreto, água e metal atenuam muito o sinal.
- **O ângulo dos ecos é ilustrativo.** Um rádio único não sabe de onde veio a reflexão.
- **É dado de terceiros.** Presença inferida por rádio já é dado pessoal em várias
  jurisdições. Se for monitorar um ambiente com outras pessoas, avise quem está lá.
