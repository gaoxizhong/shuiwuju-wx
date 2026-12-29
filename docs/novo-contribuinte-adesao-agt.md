# 新纳税人接入说明  
# Guia de adesão do novo contribuinte

软件方拿到下列资料后，即可直接配置接入。  
Com os dados abaixo, a equipa do software pode configurar a ligação de imediato.

---

## 一、对方需要提供的数据 / I. Dados a fornecer

| 序号 | 中文 | Português |
|------|------|-----------|
| 1 | 纳税人识别号 NIF | NIF do contribuinte |
| 2 | 公司法定名称 | Denominação social |
| 3 | 公司地址 | Morada |
| 4 | 联系电话、邮箱 | Telefone e e-mail |
| 5 | 收款银行及账号 | Banco e número de conta |
| 6 | IVA 制度（一般 / 简易 / 豁免） | Regime de IVA (Geral / Simplificado / Exclusão) |
| 7 | 经济活动代码 | Código de actividade económica |
| 8 | 开票场所编号 | Número do estabelecimento |
| 9 | AGT 私钥全文 | Chave privada AGT completa |

说明 / Notas：

- 只有一个开票场所时，场所编号一般为 `SEDE`。  
  Se existir apenas um local de facturação, o número costuma ser `SEDE`.
- 私钥必须完整复制，包含开头和结尾标记。请单独安全发送。  
  A chave privada deve ser copiada na íntegra, incluindo as linhas de início e fim. Enviar por canal seguro.
- 客户档案里请尽量提供客户 NIF；没有 NIF 时，系统按最终消费者处理。  
  Sempre que possível, indicar o NIF dos clientes. Sem NIF, o sistema trata o cliente como consumidor final.

---

## 二、对方自己要做的步骤 / II. Passos a cargo do contribuinte

### 1. 登录 AGT 门户 / 1. Entrar no portal da AGT

打开 / Abrir：<https://quiosqueagt.minfin.gov.ao>  
用本公司 NIF 和密码登录。  
Entrar com o NIF e a palavra-passe da empresa.

### 2. 登记开票场所 / 2. Registar o estabelecimento

核对企业资料是否最新，并登记全部开票场所。  
Confirmar se os dados da empresa estão actualizados e registar todos os estabelecimentos onde serão emitidos documentos.

### 3. 接入电子发票 / 3. Aderir à facturação electrónica

1. 进入 **Serviços gerais → Facturação Electrónica → Acessar**  
2. 点击 **Aderir à Facturação Electrónica**  
3. 开票方式选择 **Software**，不要选 Portal  
   Escolher a forma de facturação **Software**, não Portal  
4. 等待状态变为 **ACTIVA**  
   Aguardar que o estado passe a **ACTIVA**

### 4. 复制私钥 / 4. Copiar a chave privada

1. 打开 **Consultar → Detalhes da adesão**  
2. 确认开票方式为 **SOFTWARE**，状态为 **ACTIVA**  
   Confirmar forma **SOFTWARE** e estado **ACTIVA**  
3. 复制 **Chave Privada** 全文  
   Copiar a **Chave Privada** completa  
4. 不要点击 **Gerar novas chaves**  
   Não clicar em **Gerar novas chaves**

### 5. 把资料交给软件方 / 5. Entregar os dados ao software

将第一节清单中的数据和私钥发给软件方。软件方完成配置后即可开票。  
Enviar à equipa do software os dados da secção I e a chave privada. Após a configuração, a facturação pode começar.

---

## 三、交接确认 / III. Confirmação de entrega

- [ ] 第一节数据已全部提供 / Todos os dados da secção I foram entregues  
- [ ] 开票场所已在 AGT 登记 / Estabelecimento registado na AGT  
- [ ] 电子发票已接入，方式为 Software，状态为 ACTIVA / Adesão activa, forma SOFTWARE, estado ACTIVA  
- [ ] 私钥已完整交付 / Chave privada entregue na íntegra  
