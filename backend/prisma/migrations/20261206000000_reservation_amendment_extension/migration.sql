-- AlterTable: track soft-voided rooms & nights when confirmed reservations are amended
ALTER TABLE `reservation_rooms` ADD COLUMN `superseded_at` DATETIME(3) NULL;

-- AlterTable: allow multiple historical superseded nights while keeping at most one active night per (reservation_room_id, stay_date)
ALTER TABLE `reservation_room_nights`
    ADD COLUMN `superseded_at` DATETIME(3) NULL,
    ADD COLUMN `active_slot` TINYINT UNSIGNED NULL DEFAULT 1;

-- CreateIndex: create replacement unique index BEFORE dropping the old FK-backing unique index
CREATE UNIQUE INDEX `reservation_room_nights_active_stay_date_key` ON `reservation_room_nights`(`reservation_room_id`, `stay_date`, `active_slot`);

-- DropIndex
DROP INDEX `reservation_room_nights_reservation_room_id_stay_date_key` ON `reservation_room_nights`;

-- CreateIndex
CREATE INDEX `reservation_rooms_hotel_reservation_superseded_idx` ON `reservation_rooms`(`hotel_id`, `reservation_id`, `superseded_at`);

-- CreateTable
CREATE TABLE `reservation_audit_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `hotel_id` BIGINT UNSIGNED NOT NULL,
    `reservation_id` BIGINT UNSIGNED NOT NULL,
    `actor_id` BIGINT UNSIGNED NOT NULL,
    `action` ENUM('AMENDED', 'EXTENDED') NOT NULL,
    `reason` VARCHAR(2000) NOT NULL,
    `changes` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `reservation_audit_logs_hotel_id_reservation_id_created_at_idx`(`hotel_id`, `reservation_id`, `created_at`),
    INDEX `reservation_audit_logs_hotel_id_actor_id_created_at_idx`(`hotel_id`, `actor_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `reservation_audit_logs` ADD CONSTRAINT `reservation_audit_logs_hotel_id_fkey` FOREIGN KEY (`hotel_id`) REFERENCES `hotels`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservation_audit_logs` ADD CONSTRAINT `reservation_audit_logs_hotel_id_reservation_id_fkey` FOREIGN KEY (`hotel_id`, `reservation_id`) REFERENCES `reservations`(`hotel_id`, `id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `reservation_audit_logs` ADD CONSTRAINT `reservation_audit_logs_hotel_id_actor_id_fkey` FOREIGN KEY (`hotel_id`, `actor_id`) REFERENCES `staff_users`(`hotel_id`, `id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Database invariant (MySQL 8.0.16+): active_slot is 1 iff the night is not superseded.
ALTER TABLE `reservation_room_nights`
  ADD CONSTRAINT `reservation_nights_active_slot_check` CHECK (
    (`superseded_at` IS NULL AND `active_slot` = 1)
    OR (`superseded_at` IS NOT NULL AND `active_slot` IS NULL)
  );
