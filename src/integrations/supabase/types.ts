export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          ledger_date: string | null
          parsed: Json | null
          role: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          ledger_date?: string | null
          parsed?: Json | null
          role: string
          thread_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          ledger_date?: string | null
          parsed?: Json | null
          role?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          client_id: string
          created_at: string
          id: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_threads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          activity_level: string | null
          age: number | null
          auth_user_id: string | null
          created_at: string
          email: string | null
          gender: string | null
          goal: string | null
          height_in: number | null
          id: string
          invite_status: string
          name: string
          phone: string | null
          start_weight_lbs: number | null
          target_weight_lbs: number | null
          timezone: string
          trainer_id: string
          updated_at: string
          work_week_hours: number | null
        }
        ComputedFields: never
        Insert: {
          activity_level?: string | null
          age?: number | null
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          gender?: string | null
          goal?: string | null
          height_in?: number | null
          id?: string
          invite_status?: string
          name: string
          phone?: string | null
          start_weight_lbs?: number | null
          target_weight_lbs?: number | null
          timezone?: string
          trainer_id: string
          updated_at?: string
          work_week_hours?: number | null
        }
        Update: {
          activity_level?: string | null
          age?: number | null
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          gender?: string | null
          goal?: string | null
          height_in?: number | null
          id?: string
          invite_status?: string
          name?: string
          phone?: string | null
          start_weight_lbs?: number | null
          target_weight_lbs?: number | null
          timezone?: string
          trainer_id?: string
          updated_at?: string
          work_week_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_ledgers: {
        Row: {
          client_id: string
          coach_summary: string | null
          created_at: string
          est_tdee: number
          id: string
          ledger_date: string
          meals: NonNullable<Json>
          protocol: string | null
          status: string
          updated_at: string
          weigh_in_lbs: number | null
          workouts: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          client_id: string
          coach_summary?: string | null
          created_at?: string
          est_tdee?: number
          id?: string
          ledger_date: string
          meals?: NonNullable<Json>
          protocol?: string | null
          status?: string
          updated_at?: string
          weigh_in_lbs?: number | null
          workouts?: NonNullable<Json>
        }
        Update: {
          client_id?: string
          coach_summary?: string | null
          created_at?: string
          est_tdee?: number
          id?: string
          ledger_date?: string
          meals?: NonNullable<Json>
          protocol?: string | null
          status?: string
          updated_at?: string
          weigh_in_lbs?: number | null
          workouts?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "daily_ledgers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      md_vault: {
        Row: {
          client_id: string
          conditions: NonNullable<Json>
          id: string
          inflammatory_triggers: NonNullable<Json>
          injuries: NonNullable<Json>
          medications: NonNullable<Json>
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          conditions?: NonNullable<Json>
          id?: string
          inflammatory_triggers?: NonNullable<Json>
          injuries?: NonNullable<Json>
          medications?: NonNullable<Json>
          notes?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          conditions?: NonNullable<Json>
          id?: string
          inflammatory_triggers?: NonNullable<Json>
          injuries?: NonNullable<Json>
          medications?: NonNullable<Json>
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "md_vault_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_type: string | null
          activity_level: string | null
          age: number | null
          avatar_url: string | null
          created_at: string
          email: string | null
          gender: string | null
          goal: string | null
          id: string
          initials: string
          name: string
          phone: string | null
          updated_at: string
          user_id: string
          weight: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: string | null
          activity_level?: string | null
          age?: number | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          gender?: string | null
          goal?: string | null
          id?: string
          initials?: string
          name: string
          phone?: string | null
          updated_at?: string
          user_id: string
          weight?: string | null
        }
        Update: {
          account_type?: string | null
          activity_level?: string | null
          age?: number | null
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          gender?: string | null
          goal?: string | null
          id?: string
          initials?: string
          name?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
          weight?: string | null
        }
        Relationships: []
      }
      trainers: {
        Row: {
          business_name: string | null
          created_at: string
          display_name: string
          email: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          business_name?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workout_protocols: {
        Row: {
          category: string
          created_at: string
          description: string
          goal_tags: string[]
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          goal_tags?: string[]
          id: number
          name: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          goal_tags?: string[]
          id?: number
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_client_owner: { Args: { p_client_id: string }; Returns: boolean }
      trainer_owns_client: { Args: { p_client_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
