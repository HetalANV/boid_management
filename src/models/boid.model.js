import { boidSequelize } from "../db/connection.db.js";
import { DataTypes } from "sequelize";

const EKYC_InstaBOID = boidSequelize.define(
    "EKYC_InstaBOID",
    {
        RowID: {
            type: DataTypes.BIGINT,
            primaryKey: true,
            allowNull: false,
            autoIncrement: true,
            field: "RowID",
        },
        BOID: {
            type: DataTypes.STRING(20),
            allowNull: false,
            field: "BOID",
        },
        Pan: {
            type: DataTypes.STRING(12),
            allowNull: true,
            field: "Pan",
        },
        ClientCode: {
            type: DataTypes.STRING(10),
            allowNull: true,
            field: "ClientCode",
        },
        UsedStatus: {
            type: DataTypes.STRING(10),
            allowNull: true,
            field: "UsedStatus",
        },
        InsertedBy: {
            type: DataTypes.STRING(50),
            allowNull: true,
            field: "InsertedBy",
        },
        // Date fields with custom handling for MSSQL
        CDate: {
            type: DataTypes.DATE,
            allowNull: false,
            field: "CDate",
            get() {
                const rawValue = this.getDataValue('CDate');
                return rawValue; // Return Date object as-is
            },
            set(value) {
                // Accept Date object or string, Sequelize will handle conversion
                this.setDataValue('CDate', value);
            }
        },
        UDate: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "UDate",
            get() {
                const rawValue = this.getDataValue('UDate');
                return rawValue; // Return Date object as-is
            },
            set(value) {
                // Accept Date object or string, Sequelize will handle conversion
                this.setDataValue('UDate', value);
            }
        },
        updated_at: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "updated_at",
        },
    },
    {
        tableName: "EKYC_InstaBOID",
        timestamps: false, // Disable automatic timestamps, we handle CDate/UDate manually
    }
);

export default EKYC_InstaBOID;