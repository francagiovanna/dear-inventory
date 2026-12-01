-- CreateTable
CREATE TABLE `usuarios` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nome` VARCHAR(120) NOT NULL,
    `cargo` VARCHAR(80) NOT NULL,
    `login` VARCHAR(60) NOT NULL,
    `senha_hash` VARCHAR(100) NOT NULL,
    `perfil` ENUM('ADMIN', 'GERENTE', 'FINANCEIRO') NOT NULL,
    `ativo` BOOLEAN NOT NULL DEFAULT true,
    `tentativas_login` INTEGER NOT NULL DEFAULT 0,
    `bloqueado_ate` DATETIME(3) NULL,
    `ultimo_login` DATETIME(3) NULL,
    `criado_em` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizado_em` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_login_key`(`login`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categorias` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nome` VARCHAR(80) NOT NULL,
    `descricao` VARCHAR(255) NULL,
    `ativa` BOOLEAN NOT NULL DEFAULT true,
    `criada_em` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `categorias_nome_key`(`nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `produtos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `codigo` VARCHAR(50) NOT NULL,
    `nome` VARCHAR(150) NOT NULL,
    `descricao` VARCHAR(255) NULL,
    `categoria_id` INTEGER NOT NULL,
    `unidade` VARCHAR(10) NOT NULL DEFAULT 'UN',
    `custo` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `preco_venda` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `estoque_minimo` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `estoque_atual` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `controla_validade` BOOLEAN NOT NULL DEFAULT false,
    `foto_url` VARCHAR(255) NULL,
    `ativo` BOOLEAN NOT NULL DEFAULT true,
    `criado_em` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizado_em` DATETIME(3) NOT NULL,

    UNIQUE INDEX `produtos_codigo_key`(`codigo`),
    INDEX `produtos_nome_idx`(`nome`),
    INDEX `produtos_categoria_id_idx`(`categoria_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `entradas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `produto_id` INTEGER NOT NULL,
    `quantidade` DECIMAL(12, 3) NOT NULL,
    `custo_unitario` DECIMAL(12, 2) NOT NULL,
    `lote` VARCHAR(50) NULL,
    `validade` DATE NULL,
    `data_entrada` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `usuario_id` INTEGER NOT NULL,
    `observacao` VARCHAR(255) NULL,
    `saldo_apos` DECIMAL(12, 3) NULL,
    `status` ENUM('PENDENTE', 'CONCLUIDA', 'ESTORNADA', 'RECUSADA') NOT NULL DEFAULT 'CONCLUIDA',
    `tipo` ENUM('COMPRA', 'AJUSTE') NOT NULL DEFAULT 'COMPRA',
    `estornada_em` DATETIME(3) NULL,
    `estornada_por_id` INTEGER NULL,
    `justificativa_estorno` VARCHAR(255) NULL,

    INDEX `entradas_produto_id_data_entrada_idx`(`produto_id`, `data_entrada`),
    INDEX `entradas_status_data_entrada_idx`(`status`, `data_entrada`),
    INDEX `entradas_validade_idx`(`validade`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `saidas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `produto_id` INTEGER NOT NULL,
    `quantidade` DECIMAL(12, 3) NOT NULL,
    `valor_unitario` DECIMAL(12, 2) NOT NULL,
    `custo_unitario` DECIMAL(12, 2) NOT NULL,
    `tipo` ENUM('VENDA', 'DESCARTE', 'PERDA', 'DEVOLUCAO', 'AJUSTE') NOT NULL DEFAULT 'VENDA',
    `data_saida` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `usuario_id` INTEGER NOT NULL,
    `autorizada_por_id` INTEGER NULL,
    `motivo` VARCHAR(255) NULL,
    `saldo_apos` DECIMAL(12, 3) NULL,
    `status` ENUM('PENDENTE', 'CONCLUIDA', 'ESTORNADA', 'RECUSADA') NOT NULL DEFAULT 'CONCLUIDA',
    `estornada_em` DATETIME(3) NULL,
    `estornada_por_id` INTEGER NULL,
    `justificativa_estorno` VARCHAR(255) NULL,

    INDEX `saidas_produto_id_data_saida_idx`(`produto_id`, `data_saida`),
    INDEX `saidas_data_saida_idx`(`data_saida`),
    INDEX `saidas_status_data_saida_idx`(`status`, `data_saida`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `despesas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `descricao` VARCHAR(150) NOT NULL,
    `categoria` VARCHAR(60) NULL,
    `valor` DECIMAL(12, 2) NOT NULL,
    `data_lancamento` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `vencimento` DATE NOT NULL,
    `situacao` ENUM('PENDENTE', 'PAGA') NOT NULL DEFAULT 'PENDENTE',
    `data_pagamento` DATETIME(3) NULL,
    `cancelada` BOOLEAN NOT NULL DEFAULT false,
    `cancelada_em` DATETIME(3) NULL,
    `justificativa_cancelamento` VARCHAR(255) NULL,
    `observacao` VARCHAR(255) NULL,
    `usuario_id` INTEGER NOT NULL,

    INDEX `despesas_vencimento_situacao_idx`(`vencimento`, `situacao`),
    INDEX `despesas_cancelada_situacao_vencimento_idx`(`cancelada`, `situacao`, `vencimento`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `alertas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tipo` ENUM('ESTOQUE_BAIXO', 'PRODUTO_VENCENDO', 'PRODUTO_VENCIDO', 'COBRANCA_VENCENDO', 'COBRANCA_VENCIDA') NOT NULL,
    `mensagem` VARCHAR(255) NOT NULL,
    `produto_id` INTEGER NULL,
    `despesa_id` INTEGER NULL,
    `lido` BOOLEAN NOT NULL DEFAULT false,
    `criado_em` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `chave_dedupe` VARCHAR(180) NULL,

    UNIQUE INDEX `alertas_chave_dedupe_key`(`chave_dedupe`),
    INDEX `alertas_lido_criado_em_idx`(`lido`, `criado_em`),
    INDEX `alertas_tipo_produto_id_lido_idx`(`tipo`, `produto_id`, `lido`),
    INDEX `alertas_tipo_despesa_id_lido_idx`(`tipo`, `despesa_id`, `lido`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auditoria` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NULL,
    `acao` VARCHAR(60) NOT NULL,
    `entidade` VARCHAR(60) NOT NULL,
    `entidade_id` INTEGER NULL,
    `detalhes` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `criado_em` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auditoria_usuario_id_criado_em_idx`(`usuario_id`, `criado_em`),
    INDEX `auditoria_entidade_entidade_id_idx`(`entidade`, `entidade_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `configuracoes` (
    `chave` VARCHAR(60) NOT NULL,
    `valor` VARCHAR(255) NOT NULL,

    PRIMARY KEY (`chave`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `produtos` ADD CONSTRAINT `produtos_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `entradas` ADD CONSTRAINT `entradas_produto_id_fkey` FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `entradas` ADD CONSTRAINT `entradas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `entradas` ADD CONSTRAINT `entradas_estornada_por_id_fkey` FOREIGN KEY (`estornada_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saidas` ADD CONSTRAINT `saidas_produto_id_fkey` FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saidas` ADD CONSTRAINT `saidas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saidas` ADD CONSTRAINT `saidas_autorizada_por_id_fkey` FOREIGN KEY (`autorizada_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `saidas` ADD CONSTRAINT `saidas_estornada_por_id_fkey` FOREIGN KEY (`estornada_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `despesas` ADD CONSTRAINT `despesas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `alertas` ADD CONSTRAINT `alertas_produto_id_fkey` FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `alertas` ADD CONSTRAINT `alertas_despesa_id_fkey` FOREIGN KEY (`despesa_id`) REFERENCES `despesas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auditoria` ADD CONSTRAINT `auditoria_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

